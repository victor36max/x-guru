import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { type ChartSpec, renderChartPng, validateChartSpec } from "@x-guru/charts";
import type { Command } from "commander";
import type { CliContext } from "../context.js";

const CHART_KINDS = new Set([
  "quadrant",
  "unfair_ranking",
  "before_after",
  "price_breakdown",
  "table",
]);

interface ChartRenderOpts {
  spec?: string;
  specJson?: string;
  out?: string;
  svgOut?: string;
  postId?: string;
  save?: boolean;
}

function isChartSpec(value: unknown): value is ChartSpec {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const kind: unknown = Reflect.get(value, "kind");
  const title: unknown = Reflect.get(value, "title");
  const watermark: unknown = Reflect.get(value, "watermarkHandle");
  return (
    typeof kind === "string" &&
    CHART_KINDS.has(kind) &&
    typeof title === "string" &&
    typeof watermark === "string"
  );
}

function writeOptionalOutput(
  pathOpt: string | undefined,
  data: Uint8Array | string,
): string | null {
  if (pathOpt === undefined || pathOpt.trim().length === 0) {
    return null;
  }
  const resolved = resolve(pathOpt);
  mkdirSync(dirname(resolved), { recursive: true });
  if (typeof data === "string") {
    writeFileSync(resolved, data, "utf8");
  } else {
    writeFileSync(resolved, data);
  }
  return resolved;
}

function persistChartAsset(
  ctx: CliContext,
  cmd: Command,
  spec: ChartSpec,
  normalizedWatermark: string,
  width: number,
  height: number,
  outPath: string | null,
  postId: string | undefined,
) {
  return ctx.withDb(cmd, (db) =>
    db.repos.posts.createVisualAsset({
      postId: postId ?? null,
      templateType: spec.kind,
      title: spec.title,
      specJson: {
        subtitle: spec.subtitle,
        items: [],
        theme: spec.theme === "porcelain" ? "porcelain_white" : "midnight_enamel",
      },
      watermarkHandle: normalizedWatermark,
      disclaimerText: spec.disclaimer,
      widthPx: width,
      heightPx: height,
      renderedPngPath: outPath,
    }),
  );
}

function executeChartRender(ctx: CliContext, cmd: Command, opts: ChartRenderOpts): void {
  const rawJson = opts.specJson ?? (opts.spec === undefined ? "" : readFileSync(opts.spec, "utf8"));
  if (rawJson.trim().length === 0) {
    throw new Error("Provide --spec <jsonFile> or --spec-json <json>.");
  }
  const parsedSpec: unknown = JSON.parse(rawJson);
  if (!isChartSpec(parsedSpec)) {
    throw new Error("Invalid ChartSpec JSON: requires kind, title, and watermarkHandle.");
  }
  const qa = validateChartSpec(parsedSpec);
  if (!qa.ok) {
    throw new Error(`Chart QA failed: ${qa.issues.map((i) => i.code).join(", ")}`);
  }
  const rendered = renderChartPng(parsedSpec);
  const outPath = writeOptionalOutput(opts.out, rendered.png);
  const svgOutPath = writeOptionalOutput(opts.svgOut, rendered.svg);
  const savedAsset =
    opts.save === true || opts.postId !== undefined
      ? persistChartAsset(
          ctx,
          cmd,
          parsedSpec,
          qa.normalizedWatermark,
          rendered.width,
          rendered.height,
          outPath,
          opts.postId,
        )
      : null;
  ctx.emit(
    cmd,
    {
      kind: parsedSpec.kind,
      width: rendered.width,
      height: rendered.height,
      pngBytes: rendered.png.byteLength,
      outPath,
      svgOutPath,
      qa,
      savedAsset,
    },
    `Rendered ${parsedSpec.kind} (${String(rendered.width)}x${String(rendered.height)}px).`,
  );
}

export function registerIterationChartCommands(program: Command, ctx: CliContext): void {
  program
    .command("chart")
    .description("Ch 10 2,000x2,000px Visual Shape Engine")
    .command("render")
    .description("Render deterministic 2,000x2,000px SVG & PNG chart via @x-guru/charts")
    .option("--spec <path>", "Path to JSON ChartSpec file")
    .option("--spec-json <json>", "Inline JSON ChartSpec string")
    .option("--out <pngPath>", "Output PNG path")
    .option("--svg-out <svgPath>", "Optional output SVG path")
    .option("--post-id <id>", "Optional post ID to attach visual asset in SQLite")
    .option("--save", "Persist visual_assets row in SQLite")
    .action((opts: ChartRenderOpts, cmd: Command) => {
      executeChartRender(ctx, cmd, opts);
    });
}
