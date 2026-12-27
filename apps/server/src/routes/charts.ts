import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { type ChartSpec, renderChartPng, validateChartSpec } from "@x-guru/charts";
import { resolveDataDir } from "@x-guru/core/node";
import { Hono } from "hono";
import {
  parseAgentChartSpec,
  resolveConfinedChartOutPath,
  toVisualAssetSpec,
} from "../agent/tools/chart-spec.js";
import type { ServerContext } from "../context.js";
import {
  ValidationError,
  asOptBoolean,
  asOptString,
  handleRouteError,
  isPlainRecord,
  jsonValidator,
  parseEnum,
} from "../http-utils.js";

const RENDER_FORMATS = ["json", "png", "svg"] as const;
export type ChartRenderFormat = (typeof RENDER_FORMATS)[number];

export interface ChartRenderRequest {
  readonly spec: Record<string, unknown>;
  readonly format?: ChartRenderFormat;
  readonly outPath?: string;
  readonly postId?: string;
  readonly saveAsset?: boolean;
}

function parseChartRenderBody(body: Record<string, unknown>): ChartRenderRequest {
  const rawSpec = body["spec"];
  if (!isPlainRecord(rawSpec)) {
    throw new ValidationError("spec must be a ChartSpec object.");
  }
  return {
    spec: rawSpec,
    format: parseEnum(asOptString(body, "format"), RENDER_FORMATS, "render format"),
    outPath: asOptString(body, "outPath"),
    postId: asOptString(body, "postId"),
    saveAsset: asOptBoolean(body, "saveAsset"),
  };
}

function parseAndValidateSpec(rawSpec: Record<string, unknown>) {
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

function writeConfinedChartPng(ctx: ServerContext, outPath: string, png: Uint8Array): string {
  const dataDir = ctx.dataDir ?? resolveDataDir(ctx.env);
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

function executeRenderRequest(ctx: ServerContext, input: ChartRenderRequest) {
  const { spec, qa } = parseAndValidateSpec(input.spec);
  const rendered = renderChartPng(spec);
  const writtenPath =
    input.outPath !== undefined && input.outPath.trim().length > 0
      ? writeConfinedChartPng(ctx, input.outPath, rendered.png)
      : null;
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

export function createChartsRoutes(ctx: ServerContext) {
  return new Hono().post(
    "/render",
    jsonValidator<ChartRenderRequest>(parseChartRenderBody),
    (c) => {
      try {
        const input = c.req.valid("json");
        const { spec, qa, rendered, writtenPath, savedAsset } = executeRenderRequest(ctx, input);
        if (input.format === "png") {
          return new Response(Buffer.from(rendered.png), {
            status: 200,
            headers: {
              "Content-Type": "image/png",
              "X-Chart-Width": String(rendered.width),
              "X-Chart-Height": String(rendered.height),
            },
          });
        }
        if (input.format === "svg") {
          return new Response(rendered.svg, {
            status: 200,
            headers: { "Content-Type": "image/svg+xml; charset=utf-8" },
          });
        }
        return c.json(
          {
            kind: spec.kind,
            width: rendered.width,
            height: rendered.height,
            svg: rendered.svg,
            pngBase64: Buffer.from(rendered.png).toString("base64"),
            pngBytes: rendered.png.byteLength,
            outPath: writtenPath,
            qa,
            savedAsset,
          },
          200,
        );
      } catch (error) {
        return handleRouteError(c, error);
      }
    },
  );
}
