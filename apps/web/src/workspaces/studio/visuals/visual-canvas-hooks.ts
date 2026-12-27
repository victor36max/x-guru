import {
  type ChartKind,
  type ChartSpec,
  getChartDimensions,
  renderChartSvg,
  validateChartSpec,
} from "@x-guru/charts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useState } from "react";
import { createVisualAsset, queryKeys } from "../../../lib";
import { copyTextToClipboard } from "../studio-state";
import { useAgentVisualCanvasBridge } from "./visual-canvas-agent-bridge";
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

function useSaveVisualAssetMutation(params: {
  readonly activeSpec: ChartSpec;
  readonly activePostId: string | null;
  readonly numericQaVerified: boolean;
  readonly setStatus: (m: string | null) => void;
  readonly setError: (m: string | null) => void;
}) {
  const queryClient = useQueryClient();
  const dims = getChartDimensions(params.activeSpec);
  const slideOrder =
    params.activeSpec.kind === "field_guide_slide"
      ? params.activeSpec.slideNumber
      : (params.activeSpec.slideIndicator?.current ?? 1);
  const saveMutation = useMutation({
    mutationFn: () =>
      createVisualAsset({
        postId: params.activePostId,
        templateType: params.activeSpec.kind,
        title: params.activeSpec.title,
        specJson: serializeChartSpecForDb(params.activeSpec),
        watermarkHandle: params.activeSpec.watermarkHandle,
        disclaimerText: params.activeSpec.disclaimer ?? "",
        widthPx: dims.width,
        heightPx: dims.height,
        carouselSlideOrder: slideOrder,
        numericQaVerified: params.numericQaVerified,
      }),
    onSuccess: (res) => {
      params.setStatus(`Saved visual asset (${res.asset.id.slice(0, 8)}) to local Studio DB.`);
      params.setError(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.visualAssets });
    },
    onError: (err) => {
      params.setError(err instanceof Error ? err.message : "Could not save visual asset.");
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
  const dims = getChartDimensions(activeSpec);
  const handleExportPng = useCallback(() => {
    setExportPending(true);
    setError(null);
    const filename = slugifyChartFilename(
      activeSpec.title,
      activeSpec.kind,
      dims.width,
      dims.height,
    );
    void (async () => {
      try {
        const res = await rasterizeSvgToVerifiedPng(svg, filename, dims.width, dims.height);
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
  }, [activeSpec.kind, activeSpec.title, dims.height, dims.width, setError, setStatus, svg]);

  const handleCopySvg = useCallback(() => {
    void (async () => {
      const ok = await copyTextToClipboard(svg);
      if (ok) {
        setStatus(
          `Copied ${dims.width.toLocaleString("en-US")}×${dims.height.toLocaleString("en-US")}px SVG markup to clipboard.`,
        );
        setError(null);
      } else {
        setError("Clipboard write blocked in this browser.");
      }
    })();
  }, [dims.height, dims.width, setError, setStatus, svg]);

  return { exportPending, handleExportPng, handleCopySvg };
}

function useVisualCanvasNotices() {
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const clearNotices = useCallback(() => {
    setStatusMessage(null);
    setErrorMessage(null);
  }, []);
  return { statusMessage, setStatusMessage, errorMessage, setErrorMessage, clearNotices };
}

function useVisualCanvasToggles(
  activeSpec: ChartSpec,
  updateActiveSpec: (next: ChartSpec) => void,
) {
  const [mobilePreview, setMobilePreview] = useState(true);
  const [numericQaConfirmed, setNumericQaConfirmed] = useState(false);
  const handleToggleTheme = useCallback(() => {
    updateActiveSpec({ ...activeSpec, theme: toggleChartTheme(activeSpec.theme) });
  }, [activeSpec, updateActiveSpec]);
  const handleToggleMobile = useCallback(() => {
    setMobilePreview((v) => !v);
  }, []);
  const handleNumericQaChange = useCallback((checked: boolean | "indeterminate") => {
    setNumericQaConfirmed(checked === true);
  }, []);
  return {
    mobilePreview,
    numericQaConfirmed,
    setNumericQaConfirmed,
    handleToggleTheme,
    handleToggleMobile,
    handleNumericQaChange,
  };
}

function useVisualCanvasAgentMutations(
  setKind: React.Dispatch<React.SetStateAction<ChartKind>>,
  setBank: React.Dispatch<React.SetStateAction<VisualSpecBank>>,
  setNumericQaConfirmed: React.Dispatch<React.SetStateAction<boolean>>,
  clearNotices: () => void,
) {
  const applyAgentTemplate = useCallback(
    (nextKind: ChartKind, title?: string) => {
      const cleanTitle = title?.trim() ?? "";
      setKind(nextKind);
      if (cleanTitle.length > 0) {
        setBank((prev) => ({ ...prev, [nextKind]: { ...prev[nextKind], title: cleanTitle } }));
      }
      setNumericQaConfirmed(false);
      clearNotices();
    },
    [clearNotices, setBank, setKind, setNumericQaConfirmed],
  );
  const applyHydratedSpec = useCallback(
    (next: ChartSpec) => {
      setBank((prev) => ({ ...prev, [next.kind]: next }));
      setKind(next.kind);
      setNumericQaConfirmed(false);
      clearNotices();
    },
    [clearNotices, setBank, setKind, setNumericQaConfirmed],
  );
  return { applyAgentTemplate, applyHydratedSpec };
}

function useVisualCanvasState(handle: string) {
  const [kind, setKind] = useState<ChartKind>("quadrant");
  const [bank, setBank] = useState<VisualSpecBank>(() => buildInitialVisualSpecBank(handle));
  const notices = useVisualCanvasNotices();
  const activeSpec: ChartSpec = bank[kind];
  const qaReport = useMemo(() => validateChartSpec(activeSpec), [activeSpec]);
  const svg = useMemo(() => renderChartSvg(activeSpec), [activeSpec]);
  const updateRawSpec = useCallback(
    (next: ChartSpec) => {
      setBank((prev) => ({ ...prev, [next.kind]: next }));
      notices.clearNotices();
    },
    [notices],
  );
  const toggles = useVisualCanvasToggles(activeSpec, updateRawSpec);
  const { setNumericQaConfirmed } = toggles;
  const updateActiveSpec = useCallback(
    (next: ChartSpec) => {
      updateRawSpec(next);
      setNumericQaConfirmed(false);
    },
    [setNumericQaConfirmed, updateRawSpec],
  );
  const handleKindChange = useCallback(
    (next: string | null) => {
      const parsed = parseChartKind(next);
      if (parsed === null) return;
      setKind(parsed);
      setNumericQaConfirmed(false);
      notices.clearNotices();
    },
    [notices, setNumericQaConfirmed],
  );
  return {
    kind,
    setKind,
    bank,
    setBank,
    activeSpec,
    qaReport,
    svg,
    ...toggles,
    ...notices,
    numericQaVerified: qaReport.numericItems.length === 0 || toggles.numericQaConfirmed,
    updateActiveSpec,
    handleKindChange,
  };
}

export function useVisualCanvasController(handle: string, activePostId: string | null) {
  const state = useVisualCanvasState(handle);
  const { applyAgentTemplate, applyHydratedSpec } = useVisualCanvasAgentMutations(
    state.setKind,
    state.setBank,
    state.setNumericQaConfirmed,
    state.clearNotices,
  );
  useAgentVisualCanvasBridge({
    bank: state.bank,
    applyAgentTemplate,
    applyHydratedSpec,
    setStatusMessage: state.setStatusMessage,
    setErrorMessage: state.setErrorMessage,
  });
  const exportHandlers = usePngAndSvgHandlers(
    state.activeSpec,
    state.svg,
    state.setStatusMessage,
    state.setErrorMessage,
  );
  const saveHandlers = useSaveVisualAssetMutation({
    activeSpec: state.activeSpec,
    activePostId,
    numericQaVerified: state.numericQaVerified,
    setStatus: state.setStatusMessage,
    setError: state.setErrorMessage,
  });
  return { ...state, ...exportHandlers, ...saveHandlers };
}
