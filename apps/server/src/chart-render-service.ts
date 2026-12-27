import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import {
  type ChartSpec,
  type RenderedChartPng,
  renderChartPng,
  validateChartSpec,
} from "@x-guru/charts";
import type { VisualAssetRow } from "@x-guru/core/db";
import {
  parseAgentChartSpec,
  resolveConfinedChartOutPath,
  toVisualAssetSpec,
} from "./agent/tools/chart-spec.js";
import type { ServerContext } from "./context.js";
import { ValidationError } from "./http-utils.js";

export type ChartSpecQaReport = ReturnType<typeof validateChartSpec>;

export interface ChartRenderPipelineInput {
  readonly spec: Record<string, unknown>;
  readonly outPath?: string;
  readonly postId?: string;
  readonly saveAsset?: boolean;
}

export interface ChartRenderPipelineResult {
  readonly spec: ChartSpec;
  readonly qa: ChartSpecQaReport;
  readonly rendered: RenderedChartPng;
  readonly writtenPath: string | null;
  readonly savedAsset: VisualAssetRow | null;
}

function parseAndValidateChartSpec(rawSpec: Record<string, unknown>): {
  readonly spec: ChartSpec;
  readonly qa: ChartSpecQaReport;
} {
  let spec: ChartSpec;
  try {
    spec = parseAgentChartSpec(rawSpec);
  } catch (error) {
    throw new ValidationError(error instanceof Error ? error.message : "Invalid ChartSpec.");
  }
  const qa = validateChartSpec(spec);
  if (!qa.ok) {
    throw new ValidationError(`Chart spec failed QA: ${qa.issues.map((i) => i.code).join(", ")}`);
  }
  return { spec, qa };
}

function writeConfinedChartFile(
  dataDir: string,
  outPath: string | undefined,
  png: Uint8Array,
): string | null {
  if (outPath === undefined || outPath.trim().length === 0) {
    return null;
  }
  let targetPath: string;
  try {
    targetPath = resolveConfinedChartOutPath(dataDir, outPath);
  } catch (error) {
    throw new ValidationError(error instanceof Error ? error.message : "Invalid chart outPath.");
  }
  mkdirSync(dirname(targetPath), { recursive: true });
  const tempPath = `${targetPath}.${crypto.randomUUID()}.tmp`;
  writeFileSync(tempPath, png);
  renameSync(tempPath, targetPath);
  return targetPath;
}

export function executeChartRenderPipeline(
  ctx: ServerContext,
  dataDir: string,
  input: ChartRenderPipelineInput,
): ChartRenderPipelineResult {
  const { spec, qa } = parseAndValidateChartSpec(input.spec);
  const rendered = renderChartPng(spec);
  const writtenPath = writeConfinedChartFile(dataDir, input.outPath, rendered.png);
  const slideOrder =
    spec.kind === "field_guide_slide" ? spec.slideNumber : (spec.slideIndicator?.current ?? 1);
  const savedAsset =
    input.saveAsset === true || input.postId !== undefined
      ? ctx.getDb().repos.posts.createVisualAsset({
          postId: input.postId ?? null,
          templateType: spec.kind,
          title: spec.title,
          specJson: toVisualAssetSpec(spec),
          watermarkHandle: qa.normalizedWatermark,
          disclaimerText: spec.disclaimer,
          widthPx: rendered.width,
          heightPx: rendered.height,
          renderedPngPath: writtenPath,
          carouselSlideOrder: slideOrder,
        })
      : null;
  if (savedAsset !== null) {
    ctx.emitMutation("visual_assets", "create", savedAsset.id);
  }
  return { spec, qa, rendered, writtenPath, savedAsset };
}
