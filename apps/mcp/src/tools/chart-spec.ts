import { existsSync, lstatSync, realpathSync } from "node:fs";
import { dirname, isAbsolute, relative, resolve } from "node:path";
import type { ChartSpec } from "@x-guru/charts";
import { z } from "zod";

const chartToneSchema = z.enum(["neutral", "cobalt", "green", "amber", "scarlet"]);
const chartThemeSchema = z.enum(["midnight", "porcelain"]);
const watermarkPositionSchema = z.enum(["top-right", "top-left"]);
const tableAlignSchema = z.enum(["left", "center", "right"]);

const chartBaseFields = {
  title: z.string(),
  subtitle: z.string().optional(),
  watermarkHandle: z.string(),
  watermarkPosition: watermarkPositionSchema.optional(),
  disclaimer: z.string().optional(),
  includeDefaultDisclaimer: z.boolean().optional(),
  theme: chartThemeSchema.optional(),
  slideIndicator: z.object({ current: z.number(), total: z.number() }).optional(),
};

const quadrantSpecSchema = z.object({
  ...chartBaseFields,
  kind: z.literal("quadrant"),
  xAxis: z.object({ leftLabel: z.string(), rightLabel: z.string() }),
  yAxis: z.object({ topLabel: z.string(), bottomLabel: z.string() }),
  quadrantLabels: z
    .object({
      topLeft: z.string().optional(),
      topRight: z.string().optional(),
      bottomLeft: z.string().optional(),
      bottomRight: z.string().optional(),
    })
    .optional(),
  points: z.array(
    z.object({
      id: z.string(),
      label: z.string(),
      x: z.number(),
      y: z.number(),
      badge: z.string().optional(),
      debatable: z.boolean().optional(),
      tone: chartToneSchema.optional(),
    }),
  ),
});

const unfairRankingSpecSchema = z.object({
  ...chartBaseFields,
  kind: z.literal("unfair_ranking"),
  metricLabel: z.string().optional(),
  items: z.array(
    z.object({
      rank: z.union([z.number(), z.string()]),
      label: z.string(),
      valueLabel: z.string().optional(),
      score: z.number().optional(),
      note: z.string().optional(),
      debatable: z.boolean().optional(),
      tone: chartToneSchema.optional(),
    }),
  ),
});

const beforeAfterPanelSchema = z.object({
  label: z.string(),
  date: z.string(),
  headline: z.string(),
  points: z.array(z.string()),
  tone: chartToneSchema.optional(),
});

const beforeAfterSpecSchema = z.object({
  ...chartBaseFields,
  kind: z.literal("before_after"),
  before: beforeAfterPanelSchema,
  after: beforeAfterPanelSchema,
  deltaBadge: z.string().optional(),
  takeaway: z.string().optional(),
});

const priceBreakdownSpecSchema = z.object({
  ...chartBaseFields,
  kind: z.literal("price_breakdown"),
  totalLabel: z.string(),
  totalValue: z.string(),
  unit: z.string().optional(),
  items: z.array(
    z.object({
      label: z.string(),
      amount: z.number(),
      formattedValue: z.string(),
      shareLabel: z.string().optional(),
      note: z.string().optional(),
      highlight: z.boolean().optional(),
      tone: chartToneSchema.optional(),
    }),
  ),
  showStackedBar: z.boolean().optional(),
});

const tableSpecSchema = z.object({
  ...chartBaseFields,
  kind: z.literal("table"),
  columns: z.array(
    z.object({
      label: z.string(),
      align: tableAlignSchema.optional(),
      widthRatio: z.number().optional(),
    }),
  ),
  rows: z.array(
    z.object({
      cells: z.array(z.string()),
      highlight: z.boolean().optional(),
      tone: chartToneSchema.optional(),
    }),
  ),
  summaryNote: z.string().optional(),
});

export const chartSpecSchema = z.discriminatedUnion("kind", [
  quadrantSpecSchema,
  unfairRankingSpecSchema,
  beforeAfterSpecSchema,
  priceBreakdownSpecSchema,
  tableSpecSchema,
]);

export function parseMcpChartSpec(value: unknown): ChartSpec {
  const parsed = chartSpecSchema.safeParse(value);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    const path = firstIssue === undefined ? "spec" : firstIssue.path.join(".") || "spec";
    const reason = firstIssue === undefined ? "invalid schema" : firstIssue.message;
    throw new Error(`Invalid ChartSpec (${path}): ${reason}`);
  }
  return parsed.data;
}

function isSymbolicLinkPath(targetPath: string): boolean {
  try {
    return lstatSync(targetPath).isSymbolicLink();
  } catch {
    return false;
  }
}

export { toVisualAssetSpec } from "./chart-asset.js";

export function resolveConfinedChartOutPath(dataDir: string, outPath: string): string {
  const trimmed = outPath.trim();
  if (trimmed.length === 0) {
    throw new Error("outPath cannot be empty.");
  }
  const rootDir = resolve(dataDir);
  const candidate = resolve(rootDir, trimmed);
  const rel = relative(rootDir, candidate);
  if (rel === "" || rel.startsWith("..") || isAbsolute(rel)) {
    throw new Error(
      `outPath must stay inside XGURU_DATA_DIR (${rootDir}); path traversal is not allowed.`,
    );
  }
  if (isSymbolicLinkPath(candidate)) {
    throw new Error("outPath cannot target a symbolic link.");
  }
  if (existsSync(rootDir)) {
    const realRoot = realpathSync(rootDir);
    let ancestor = dirname(candidate);
    while (!existsSync(ancestor)) {
      const parent = dirname(ancestor);
      if (parent === ancestor) {
        break;
      }
      ancestor = parent;
    }
    if (existsSync(ancestor)) {
      const realRel = relative(realRoot, realpathSync(ancestor));
      if (realRel.startsWith("..") || isAbsolute(realRel)) {
        throw new Error(`outPath resolves outside XGURU_DATA_DIR (${realRoot}) via symlink.`);
      }
    }
  }
  return candidate;
}
