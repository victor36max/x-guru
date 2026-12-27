import type { ChartKind, ChartSpec } from "@x-guru/charts";
import { useCallback, useEffect, useRef } from "react";
import { fetchVisualAssets, useAgentChartStage } from "../../../lib";
import { VISUAL_TEMPLATE_OPTIONS, type VisualSpecBank } from "./visual-canvas-defaults";
import { hydrateChartSpecFromVisualAsset } from "./visual-canvas-hydrate";

function parseDirectChartKind(value: string): ChartKind | null {
  return VISUAL_TEMPLATE_OPTIONS.find((opt) => opt.value === value)?.value ?? null;
}

async function resolveSavedVisualAsset(
  chartAssetId: string,
  fallbackBank: VisualSpecBank,
  title?: string,
): Promise<
  | { readonly ok: true; readonly spec: ChartSpec; readonly assetId: string }
  | { readonly ok: false; readonly error: string }
> {
  try {
    const { assets } = await fetchVisualAssets();
    const matched = assets.find((asset) => asset.id === chartAssetId);
    if (matched === undefined) {
      return {
        ok: false,
        error: `Saved chart asset "${chartAssetId}" was not found in Studio DB.`,
      };
    }
    return {
      ok: true,
      spec: hydrateChartSpecFromVisualAsset(matched, fallbackBank, title),
      assetId: matched.id,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Could not load saved chart asset.",
    };
  }
}

export interface AgentVisualCanvasBridgeParams {
  readonly bank: VisualSpecBank;
  readonly applyAgentTemplate: (kind: ChartKind, title?: string) => void;
  readonly applyHydratedSpec: (spec: ChartSpec) => void;
  readonly setStatusMessage: (m: string | null) => void;
  readonly setErrorMessage: (m: string | null) => void;
}

export function useAgentVisualCanvasBridge(p: AgentVisualCanvasBridgeParams): void {
  const { bank, applyAgentTemplate, applyHydratedSpec, setStatusMessage, setErrorMessage } = p;
  const bankRef = useRef(bank);
  const mountedRef = useRef(true);
  const requestSeqRef = useRef(0);
  useEffect(() => {
    bankRef.current = bank;
  }, [bank]);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const handleAgentChartStage = useCallback(
    (chartAssetId: string, title?: string) => {
      requestSeqRef.current += 1;
      const reqSeq = requestSeqRef.current;
      const directKind = parseDirectChartKind(chartAssetId);
      if (directKind !== null) {
        applyAgentTemplate(directKind, title);
        setStatusMessage(
          title === undefined
            ? `Staged ${directKind.replaceAll("_", " ")} chart template from agent.`
            : `Staged "${title}" (${directKind.replaceAll("_", " ")}) chart preview from agent.`,
        );
        return;
      }
      void (async () => {
        const result = await resolveSavedVisualAsset(chartAssetId, bankRef.current, title);
        if (!mountedRef.current || requestSeqRef.current !== reqSeq) {
          return;
        }
        if (!result.ok) {
          setStatusMessage(null);
          setErrorMessage(result.error);
          return;
        }
        applyHydratedSpec(result.spec);
        setStatusMessage(
          `Loaded saved ${result.spec.kind.replaceAll("_", " ")} chart "${result.spec.title}" (${result.assetId.slice(0, 8)}) in Visual Canvas.`,
        );
      })();
    },
    [applyAgentTemplate, applyHydratedSpec, setErrorMessage, setStatusMessage],
  );
  useAgentChartStage(handleAgentChartStage);
}
