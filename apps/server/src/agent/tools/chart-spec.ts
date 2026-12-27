import { existsSync, lstatSync, realpathSync } from "node:fs";
import { dirname, isAbsolute, relative, resolve } from "node:path";
import {
  arr,
  bool,
  compile,
  lit,
  num,
  obj,
  oneOf,
  opt,
  str,
  union,
} from "@earendil-works/pi-schema";
import type { ChartSpec } from "@x-guru/charts";

const chartToneSchema = oneOf(["neutral", "cobalt", "green", "amber", "scarlet"] as const);
const chartThemeSchema = oneOf(["midnight", "porcelain"] as const);
const watermarkPositionSchema = oneOf(["top-right", "top-left"] as const);
const tableAlignSchema = oneOf(["left", "center", "right"] as const);

const chartBaseFields = {
  title: str(),
  subtitle: opt(str()),
  watermarkHandle: str(),
  watermarkPosition: opt(watermarkPositionSchema),
  disclaimer: opt(str()),
  includeDefaultDisclaimer: opt(bool()),
  theme: opt(chartThemeSchema),
  slideIndicator: opt(obj({ current: num(), total: num() })),
};

const quadrantSpecSchema = obj({
  ...chartBaseFields,
  kind: lit("quadrant"),
  xAxis: obj({ leftLabel: str(), rightLabel: str() }),
  yAxis: obj({ topLabel: str(), bottomLabel: str() }),
  quadrantLabels: opt(
    obj({
      topLeft: opt(str()),
      topRight: opt(str()),
      bottomLeft: opt(str()),
      bottomRight: opt(str()),
    }),
  ),
  points: arr(
    obj({
      id: str(),
      label: str(),
      x: num(),
      y: num(),
      badge: opt(str()),
      debatable: opt(bool()),
      tone: opt(chartToneSchema),
    }),
  ),
});

const unfairRankingSpecSchema = obj({
  ...chartBaseFields,
  kind: lit("unfair_ranking"),
  metricLabel: opt(str()),
  items: arr(
    obj({
      rank: union([num(), str()]),
      label: str(),
      valueLabel: opt(str()),
      score: opt(num()),
      note: opt(str()),
      debatable: opt(bool()),
      tone: opt(chartToneSchema),
    }),
  ),
});

const beforeAfterPanelSchema = obj({
  label: str(),
  date: str(),
  headline: str(),
  points: arr(str()),
  tone: opt(chartToneSchema),
});

const beforeAfterSpecSchema = obj({
  ...chartBaseFields,
  kind: lit("before_after"),
  before: beforeAfterPanelSchema,
  after: beforeAfterPanelSchema,
  deltaBadge: opt(str()),
  takeaway: opt(str()),
});

const priceBreakdownSpecSchema = obj({
  ...chartBaseFields,
  kind: lit("price_breakdown"),
  totalLabel: str(),
  totalValue: str(),
  unit: opt(str()),
  items: arr(
    obj({
      label: str(),
      amount: num(),
      formattedValue: str(),
      shareLabel: opt(str()),
      note: opt(str()),
      highlight: opt(bool()),
      tone: opt(chartToneSchema),
    }),
  ),
  showStackedBar: opt(bool()),
});

const tableSpecSchema = obj({
  ...chartBaseFields,
  kind: lit("table"),
  columns: arr(
    obj({
      label: str(),
      align: opt(tableAlignSchema),
      widthRatio: opt(num()),
    }),
  ),
  rows: arr(
    obj({
      cells: arr(str()),
      highlight: opt(bool()),
      tone: opt(chartToneSchema),
    }),
  ),
  summaryNote: opt(str()),
});

export const chartSpecSchema = union([
  quadrantSpecSchema,
  unfairRankingSpecSchema,
  beforeAfterSpecSchema,
  priceBreakdownSpecSchema,
  tableSpecSchema,
]);

const compiledChartSpecValidator = compile(chartSpecSchema);

export function parseAgentChartSpec(value: unknown): ChartSpec {
  const parsed = compiledChartSpecValidator.validate(value);
  if (!parsed.ok) {
    const firstIssue = parsed.errors[0];
    const path =
      firstIssue === undefined || firstIssue.path.length === 0 ? "spec" : firstIssue.path;
    const reason = firstIssue === undefined ? "invalid schema" : firstIssue.message;
    throw new Error(`Invalid ChartSpec (${path}): ${reason}`);
  }
  return parsed.value;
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
