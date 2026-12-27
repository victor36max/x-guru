import type {
  BeforeAfterChartSpec,
  BeforeAfterPanel,
  ChartSpec,
  ChartThemeMode,
  ChartTone,
  PriceBreakdownChartSpec,
  PriceBreakdownItem,
  QuadrantChartSpec,
  QuadrantPoint,
  RankingItem,
  TableChartSpec,
  TableRow,
  UnfairRankingChartSpec,
} from "@x-guru/charts";
import type { VisualAssetDto } from "../../../lib";
import type { VisualSpecBank } from "./visual-canvas-defaults";
import { hydrateFieldGuideSlide } from "./visual-field-guide-hydrate";

type SpecItem = Readonly<Record<string, string | number | boolean | null>>;

const CHART_TONES: readonly ChartTone[] = ["neutral", "cobalt", "green", "amber", "scarlet"];
const TABLE_META_KEYS = new Set(["rowIndex", "highlight", "tone"]);

function readStr(item: SpecItem, key: string): string | undefined {
  const value = item[key];
  const trimmed = typeof value === "string" ? value.trim() : "";
  return trimmed.length > 0 ? trimmed : undefined;
}

function readNum(item: SpecItem, key: string): number | undefined {
  const value = item[key];
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function readTone(item: SpecItem): ChartTone | undefined {
  const raw = readStr(item, "tone");
  return raw === undefined ? undefined : CHART_TONES.find((tone) => tone === raw);
}

function splitPair(raw: string | undefined, sep: string): readonly [string, string] | null {
  const idx = raw === undefined ? -1 : raw.indexOf(sep);
  if (raw === undefined || idx < 0) return null;
  const first = raw.slice(0, idx).trim();
  const second = raw.slice(idx + sep.length).trim();
  return first.length > 0 && second.length > 0 ? [first, second] : null;
}

function hydrateBase(
  asset: VisualAssetDto,
  fallback: ChartSpec,
  titleOverride?: string,
): Pick<ChartSpec, "title" | "subtitle" | "theme" | "watermarkHandle" | "disclaimer"> {
  const cleanOverride = titleOverride?.trim() ?? "";
  const cleanAssetTitle = asset.title.trim();
  const title =
    cleanOverride.length > 0
      ? cleanOverride
      : cleanAssetTitle.length > 0
        ? cleanAssetTitle
        : fallback.title;
  const theme: ChartThemeMode =
    asset.specJson.theme === "porcelain_white"
      ? "porcelain"
      : asset.specJson.theme === "midnight_enamel"
        ? "midnight"
        : (fallback.theme ?? "midnight");
  const cleanSubtitle = asset.specJson.subtitle?.trim() ?? "";
  const cleanHandle = asset.watermarkHandle.trim();
  const cleanDisclaimer = asset.disclaimerText.trim();
  return {
    title,
    subtitle: cleanSubtitle.length > 0 ? cleanSubtitle : fallback.subtitle,
    theme,
    watermarkHandle: cleanHandle.length > 0 ? cleanHandle : fallback.watermarkHandle,
    disclaimer: cleanDisclaimer.length > 0 ? cleanDisclaimer : fallback.disclaimer,
  };
}

function hydrateQuadrant(
  asset: VisualAssetDto,
  fallback: QuadrantChartSpec,
  titleOverride?: string,
): QuadrantChartSpec {
  const xPair = splitPair(asset.specJson.axisXLabel, "<->");
  const yPair = splitPair(asset.specJson.axisYLabel, "<->");
  const points: QuadrantPoint[] = [];
  for (const [idx, item] of asset.specJson.items.entries()) {
    const label = readStr(item, "label");
    const x = readNum(item, "x");
    const y = readNum(item, "y");
    if (label !== undefined && x !== undefined && y !== undefined) {
      points.push({
        id: readStr(item, "id") ?? `p-${String(idx + 1)}`,
        label,
        x,
        y,
        badge: readStr(item, "badge"),
        debatable: item["debatable"] === true,
        tone: readTone(item),
      });
    }
  }
  return {
    ...fallback,
    ...hydrateBase(asset, fallback, titleOverride),
    xAxis: xPair === null ? fallback.xAxis : { leftLabel: xPair[0], rightLabel: xPair[1] },
    yAxis: yPair === null ? fallback.yAxis : { bottomLabel: yPair[0], topLabel: yPair[1] },
    points: points.length > 0 ? points : fallback.points,
  };
}

function hydrateRanking(
  asset: VisualAssetDto,
  fallback: UnfairRankingChartSpec,
  titleOverride?: string,
): UnfairRankingChartSpec {
  const items: RankingItem[] = [];
  for (const [idx, item] of asset.specJson.items.entries()) {
    const label = readStr(item, "label");
    if (label === undefined) {
      continue;
    }
    const rawRank = item["rank"];
    const rank = typeof rawRank === "number" || typeof rawRank === "string" ? rawRank : idx + 1;
    items.push({
      rank,
      label,
      valueLabel: readStr(item, "valueLabel"),
      score: readNum(item, "score"),
      note: readStr(item, "note"),
      debatable: item["debatable"] === true,
      tone: readTone(item),
    });
  }
  const metricLabel = asset.specJson.axisXLabel?.trim();
  return {
    ...fallback,
    ...hydrateBase(asset, fallback, titleOverride),
    metricLabel:
      metricLabel !== undefined && metricLabel.length > 0 ? metricLabel : fallback.metricLabel,
    items: items.length > 0 ? items : fallback.items,
  };
}

function hydrateBeforeAfterPanel(
  item: SpecItem | undefined,
  fallback: BeforeAfterPanel,
): BeforeAfterPanel {
  if (item === undefined) {
    return fallback;
  }
  const rawPoints = readStr(item, "points");
  const points =
    rawPoints === undefined
      ? fallback.points
      : rawPoints
          .split("|")
          .map((part) => part.trim())
          .filter((part) => part.length > 0);
  return {
    label: readStr(item, "label") ?? fallback.label,
    date: readStr(item, "date") ?? fallback.date,
    headline: readStr(item, "headline") ?? fallback.headline,
    points: points.length > 0 ? points : fallback.points,
    tone: readTone(item) ?? fallback.tone,
  };
}

function hydrateBeforeAfter(
  asset: VisualAssetDto,
  fallback: BeforeAfterChartSpec,
  titleOverride?: string,
): BeforeAfterChartSpec {
  const beforeItem = asset.specJson.items.find((item) => readStr(item, "side") === "before");
  const afterItem = asset.specJson.items.find((item) => readStr(item, "side") === "after");
  return {
    ...fallback,
    ...hydrateBase(asset, fallback, titleOverride),
    before: hydrateBeforeAfterPanel(beforeItem, fallback.before),
    after: hydrateBeforeAfterPanel(afterItem, fallback.after),
    deltaBadge:
      (afterItem === undefined ? undefined : readStr(afterItem, "deltaBadge")) ??
      fallback.deltaBadge,
    takeaway:
      (afterItem === undefined ? undefined : readStr(afterItem, "takeaway")) ?? fallback.takeaway,
  };
}

function hydratePriceBreakdown(
  asset: VisualAssetDto,
  fallback: PriceBreakdownChartSpec,
  titleOverride?: string,
): PriceBreakdownChartSpec {
  const items: PriceBreakdownItem[] = [];
  for (const item of asset.specJson.items) {
    const label = readStr(item, "label");
    const amount = readNum(item, "amount");
    const formattedValue = readStr(item, "formattedValue");
    if (label !== undefined && amount !== undefined && formattedValue !== undefined) {
      items.push({
        label,
        amount,
        formattedValue,
        shareLabel: readStr(item, "shareLabel"),
        note: readStr(item, "note"),
        highlight: item["highlight"] === true,
        tone: readTone(item),
      });
    }
  }
  const first = asset.specJson.items[0];
  const axisTotal = splitPair(asset.specJson.axisYLabel, ":");
  const totalLabel =
    (first === undefined ? undefined : readStr(first, "totalLabel")) ??
    axisTotal?.[0] ??
    fallback.totalLabel;
  const totalValue =
    (first === undefined ? undefined : readStr(first, "totalValue")) ??
    axisTotal?.[1] ??
    fallback.totalValue;
  return {
    ...fallback,
    ...hydrateBase(asset, fallback, titleOverride),
    totalLabel,
    totalValue,
    items: items.length > 0 ? items : fallback.items,
  };
}

function hydratePipeTableRows(items: readonly SpecItem[]): readonly TableRow[] {
  const rows: TableRow[] = [];
  for (const item of items) {
    const rawCells = readStr(item, "cells");
    if (rawCells !== undefined) {
      rows.push({
        cells: rawCells.split("|").map((cell) => cell.trim()),
        highlight: item["highlight"] === true,
        tone: readTone(item),
      });
    }
  }
  return rows;
}

function hydrateTable(
  asset: VisualAssetDto,
  fallback: TableChartSpec,
  titleOverride?: string,
): TableChartSpec {
  const base = hydrateBase(asset, fallback, titleOverride);
  const first = asset.specJson.items[0];
  if (first === undefined) {
    return { ...fallback, ...base };
  }
  if (typeof first["cells"] === "string") {
    const rows = hydratePipeTableRows(asset.specJson.items);
    return { ...fallback, ...base, rows: rows.length > 0 ? rows : fallback.rows };
  }
  const colLabels = Object.keys(first).filter((key) => !TABLE_META_KEYS.has(key));
  if (colLabels.length === 0) {
    return { ...fallback, ...base };
  }
  const columns = colLabels.map((label) => ({ label, align: "left" as const }));
  const rows: TableRow[] = asset.specJson.items.map((item) => ({
    cells: colLabels.map((col) => {
      const value = item[col];
      return value === null || value === undefined ? "" : String(value);
    }),
    highlight: item["highlight"] === true,
    tone: readTone(item),
  }));
  return { ...fallback, ...base, columns, rows };
}

export function hydrateChartSpecFromVisualAsset(
  asset: VisualAssetDto,
  fallbackBank: VisualSpecBank,
  titleOverride?: string,
): ChartSpec {
  if (asset.templateType === "quadrant")
    return hydrateQuadrant(asset, fallbackBank.quadrant, titleOverride);
  if (asset.templateType === "unfair_ranking")
    return hydrateRanking(asset, fallbackBank.unfair_ranking, titleOverride);
  if (asset.templateType === "before_after")
    return hydrateBeforeAfter(asset, fallbackBank.before_after, titleOverride);
  if (asset.templateType === "price_breakdown")
    return hydratePriceBreakdown(asset, fallbackBank.price_breakdown, titleOverride);
  if (asset.templateType === "field_guide_slide") {
    return hydrateFieldGuideSlide(
      asset,
      fallbackBank.field_guide_slide,
      hydrateBase(asset, fallbackBank.field_guide_slide, titleOverride),
    );
  }
  return hydrateTable(asset, fallbackBank.table, titleOverride);
}
