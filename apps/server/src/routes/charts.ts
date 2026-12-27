import { resolveDataDir } from "@x-guru/core/node";
import { Hono } from "hono";
import { executeChartRenderPipeline } from "../chart-render-service.js";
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

export function createChartsRoutes(ctx: ServerContext) {
  return new Hono().post(
    "/render",
    jsonValidator<ChartRenderRequest>(parseChartRenderBody),
    (c) => {
      try {
        const input = c.req.valid("json");
        const dataDir = ctx.dataDir ?? resolveDataDir(ctx.env);
        const { spec, qa, rendered, writtenPath, savedAsset } = executeChartRenderPipeline(
          ctx,
          dataDir,
          input,
        );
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
