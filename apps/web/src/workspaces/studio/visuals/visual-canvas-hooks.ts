import { CHART_DIMENSION_PX, type ChartKind, type ChartSpec, renderChartSvg } from "@x-guru/charts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useState } from "react";
import { createVisualAsset, queryKeys } from "../../../lib";
import { copyTextToClipboard } from "../studio-state";
import {
  VISUAL_TEMPLATE_OPTIONS,
  type VisualSpecBank,
  buildInitialVisualSpecBank,
  serializeChartSpecForDb,
  slugifyChartFilename,
  toggleChartTheme,
} from "./visual-canvas-defaults";
import { rasterizeSvgToVerifiedPng, triggerPngDownload } from "./visual-canvas-export";

function parseChartKind(value: string | null): ChartKind | null {
  return VISUAL_TEMPLATE_OPTIONS.find((opt) => opt.value === value)?.value ?? null;
}

function useSaveVisualAssetMutation(
  activeSpec: ChartSpec,
  activePostId: string | null,
  setStatus: (m: string | null) => void,
  setError: (m: string | null) => void,
) {
  const queryClient = useQueryClient();
  const saveMutation = useMutation({
    mutationFn: () =>
      createVisualAsset({
        postId: activePostId,
        templateType: activeSpec.kind,
        title: activeSpec.title,
        specJson: serializeChartSpecForDb(activeSpec),
        watermarkHandle: activeSpec.watermarkHandle,
        disclaimerText: activeSpec.disclaimer ?? "",
        widthPx: CHART_DIMENSION_PX,
        heightPx: CHART_DIMENSION_PX,
        carouselSlideOrder: 1,
        numericQaVerified: true,
      }),
    onSuccess: (res) => {
      setStatus(`Saved visual asset (${res.asset.id.slice(0, 8)}) to local Studio DB.`);
      setError(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.visualAssets });
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : "Could not save visual asset.");
    },
  });
  const handleSaveAsset = useCallback(() => {
    saveMutation.mutate();
  }, [saveMutation]);
  return { savePending: saveMutation.isPending, handleSaveAsset };
}

function usePngAndSvgHandlers(
  activeSpec: ChartSpec,
  svg: string,
  setStatus: (m: string | null) => void,
  setError: (m: string | null) => void,
) {
  const [exportPending, setExportPending] = useState(false);
  const handleExportPng = useCallback(() => {
    setExportPending(true);
    setError(null);
    const filename = slugifyChartFilename(activeSpec.title, activeSpec.kind);
    void (async () => {
      try {
        const res = await rasterizeSvgToVerifiedPng(svg, filename);
        triggerPngDownload(res.blob, res.filename);
        const kb = Math.max(1, Math.round(res.byteLength / 1024));
        setStatus(
          `Exported verified ${String(res.width)}×${String(res.height)}px PNG (${String(kb)} KB) — ${res.filename}`,
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not export PNG.");
      } finally {
        setExportPending(false);
      }
    })();
  }, [activeSpec.kind, activeSpec.title, setError, setStatus, svg]);

  const handleCopySvg = useCallback(() => {
    void (async () => {
      const ok = await copyTextToClipboard(svg);
      if (ok) {
        setStatus("Copied 2,000×2,000px SVG markup to clipboard.");
        setError(null);
      } else {
        setError("Clipboard write blocked in this browser.");
      }
    })();
  }, [setError, setStatus, svg]);

  return { exportPending, handleExportPng, handleCopySvg };
}

export function useVisualCanvasController(handle: string, activePostId: string | null) {
  const [kind, setKind] = useState<ChartKind>("quadrant");
  const [bank, setBank] = useState<VisualSpecBank>(() => buildInitialVisualSpecBank(handle));
  const [mobilePreview, setMobilePreview] = useState(true);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const activeSpec: ChartSpec = bank[kind];
  const svg = useMemo(() => renderChartSvg(activeSpec), [activeSpec]);

  const updateActiveSpec = useCallback((next: ChartSpec) => {
    setBank((prev) => ({ ...prev, [next.kind]: next }));
    setStatusMessage(null);
    setErrorMessage(null);
  }, []);
  const handleKindChange = useCallback((next: string | null) => {
    const parsed = parseChartKind(next);
    if (parsed !== null) {
      setKind(parsed);
      setStatusMessage(null);
      setErrorMessage(null);
    }
  }, []);
  const handleToggleTheme = useCallback(() => {
    updateActiveSpec({ ...activeSpec, theme: toggleChartTheme(activeSpec.theme) });
  }, [activeSpec, updateActiveSpec]);
  const handleToggleMobile = useCallback(() => {
    setMobilePreview((v) => !v);
  }, []);

  return {
    kind,
    activeSpec,
    svg,
    mobilePreview,
    statusMessage,
    errorMessage,
    updateActiveSpec,
    handleKindChange,
    handleToggleTheme,
    handleToggleMobile,
    ...usePngAndSvgHandlers(activeSpec, svg, setStatusMessage, setErrorMessage),
    ...useSaveVisualAssetMutation(activeSpec, activePostId, setStatusMessage, setErrorMessage),
  };
}
