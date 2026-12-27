import type {
  BeforeAfterChartSpec,
  BeforeAfterPanel,
  ChartSpec,
  ChartSpecBase,
  ChartThemeMode,
  ChartTone,
  PriceBreakdownChartSpec,
  PriceBreakdownItem,
  QuadrantChartSpec,
  QuadrantPoint,
  QuadrantZoneLabels,
  RankingItem,
  SlideIndicator,
  TableChartSpec,
  TableColumn,
  TableColumnAlign,
  TableRow,
  UnfairRankingChartSpec,
  WatermarkPosition,
} from "@x-guru/charts";
import { parseFieldGuideSlideSpec } from "./chart-field-guide.js";
import {
  optionalBoolean,
  optionalEnum,
  optionalNumber,
  optionalString,
  requireArray,
  requireNumber,
  requireObject,
  requireString,
  requireStringArray,
} from "./chart-primitives.js";

const CHART_TONES: readonly ChartTone[] = ["neutral", "cobalt", "green", "amber", "scarlet"];
const CHART_THEMES: readonly ChartThemeMode[] = ["midnight", "porcelain"];
const WATERMARK_POSITIONS: readonly WatermarkPosition[] = ["top-right", "top-left"];
const TABLE_ALIGNS: readonly TableColumnAlign[] = ["left", "center", "right"];

function parseSlideIndicator(obj: object): SlideIndicator | undefined {
  const raw: unknown = Reflect.get(obj, "slideIndicator");
  if (raw === undefined) {
    return undefined;
  }
  const slideObj = requireObject(raw, "slideIndicator");
  return {
    current: requireNumber(slideObj, "current", "slideIndicator.current"),
    total: requireNumber(slideObj, "total", "slideIndicator.total"),
  };
}

function parseBaseFields(obj: object): Omit<ChartSpecBase, "kind"> {
  return {
    title: requireString(obj, "title", "title"),
    subtitle: optionalString(obj, "subtitle", "subtitle"),
    watermarkHandle: requireString(obj, "watermarkHandle", "watermarkHandle"),
    watermarkPosition: optionalEnum(
      obj,
      "watermarkPosition",
      WATERMARK_POSITIONS,
      "watermarkPosition",
    ),
    disclaimer: optionalString(obj, "disclaimer", "disclaimer"),
    includeDefaultDisclaimer: optionalBoolean(
      obj,
      "includeDefaultDisclaimer",
      "includeDefaultDisclaimer",
    ),
    theme: optionalEnum(obj, "theme", CHART_THEMES, "theme"),
    slideIndicator: parseSlideIndicator(obj),
  };
}

function parseQuadrantLabels(obj: object): QuadrantZoneLabels | undefined {
  const raw: unknown = Reflect.get(obj, "quadrantLabels");
  if (raw === undefined) {
    return undefined;
  }
  const qObj = requireObject(raw, "quadrantLabels");
  return {
    topLeft: optionalString(qObj, "topLeft", "quadrantLabels.topLeft"),
    topRight: optionalString(qObj, "topRight", "quadrantLabels.topRight"),
    bottomLeft: optionalString(qObj, "bottomLeft", "quadrantLabels.bottomLeft"),
    bottomRight: optionalString(qObj, "bottomRight", "quadrantLabels.bottomRight"),
  };
}

function parseQuadrantPoint(raw: unknown, idx: number): QuadrantPoint {
  const prefix = `points[${String(idx)}]`;
  const pt = requireObject(raw, prefix);
  return {
    id: requireString(pt, "id", `${prefix}.id`),
    label: requireString(pt, "label", `${prefix}.label`),
    x: requireNumber(pt, "x", `${prefix}.x`),
    y: requireNumber(pt, "y", `${prefix}.y`),
    badge: optionalString(pt, "badge", `${prefix}.badge`),
    debatable: optionalBoolean(pt, "debatable", `${prefix}.debatable`),
    tone: optionalEnum(pt, "tone", CHART_TONES, `${prefix}.tone`),
  };
}

function parseQuadrantSpec(obj: object, base: Omit<ChartSpecBase, "kind">): QuadrantChartSpec {
  const xAxis = requireObject(Reflect.get(obj, "xAxis"), "xAxis");
  const yAxis = requireObject(Reflect.get(obj, "yAxis"), "yAxis");
  return {
    ...base,
    kind: "quadrant",
    xAxis: {
      leftLabel: requireString(xAxis, "leftLabel", "xAxis.leftLabel"),
      rightLabel: requireString(xAxis, "rightLabel", "xAxis.rightLabel"),
    },
    yAxis: {
      topLabel: requireString(yAxis, "topLabel", "yAxis.topLabel"),
      bottomLabel: requireString(yAxis, "bottomLabel", "yAxis.bottomLabel"),
    },
    quadrantLabels: parseQuadrantLabels(obj),
    points: requireArray(obj, "points", "points").map((pt, idx) => parseQuadrantPoint(pt, idx)),
  };
}

function parseRankingItem(raw: unknown, idx: number): RankingItem {
  const prefix = `items[${String(idx)}]`;
  const item = requireObject(raw, prefix);
  const rank: unknown = Reflect.get(item, "rank");
  if (typeof rank !== "string" && (typeof rank !== "number" || !Number.isFinite(rank))) {
    throw new TypeError(`Invalid ChartSpec: ${prefix}.rank must be a string or finite number.`);
  }
  return {
    rank,
    label: requireString(item, "label", `${prefix}.label`),
    valueLabel: optionalString(item, "valueLabel", `${prefix}.valueLabel`),
    score: optionalNumber(item, "score", `${prefix}.score`),
    note: optionalString(item, "note", `${prefix}.note`),
    debatable: optionalBoolean(item, "debatable", `${prefix}.debatable`),
    tone: optionalEnum(item, "tone", CHART_TONES, `${prefix}.tone`),
  };
}

function parseRankingSpec(obj: object, base: Omit<ChartSpecBase, "kind">): UnfairRankingChartSpec {
  return {
    ...base,
    kind: "unfair_ranking",
    metricLabel: optionalString(obj, "metricLabel", "metricLabel"),
    items: requireArray(obj, "items", "items").map((item, idx) => parseRankingItem(item, idx)),
  };
}

function parseBeforeAfterPanel(raw: unknown, label: string): BeforeAfterPanel {
  const panel = requireObject(raw, label);
  return {
    label: requireString(panel, "label", `${label}.label`),
    date: requireString(panel, "date", `${label}.date`),
    headline: requireString(panel, "headline", `${label}.headline`),
    points: requireStringArray(panel, "points", `${label}.points`),
    tone: optionalEnum(panel, "tone", CHART_TONES, `${label}.tone`),
  };
}

function parseBeforeAfterSpec(
  obj: object,
  base: Omit<ChartSpecBase, "kind">,
): BeforeAfterChartSpec {
  return {
    ...base,
    kind: "before_after",
    before: parseBeforeAfterPanel(Reflect.get(obj, "before"), "before"),
    after: parseBeforeAfterPanel(Reflect.get(obj, "after"), "after"),
    deltaBadge: optionalString(obj, "deltaBadge", "deltaBadge"),
    takeaway: optionalString(obj, "takeaway", "takeaway"),
  };
}

function parsePriceBreakdownItem(raw: unknown, idx: number): PriceBreakdownItem {
  const prefix = `items[${String(idx)}]`;
  const item = requireObject(raw, prefix);
  return {
    label: requireString(item, "label", `${prefix}.label`),
    amount: requireNumber(item, "amount", `${prefix}.amount`),
    formattedValue: requireString(item, "formattedValue", `${prefix}.formattedValue`),
    shareLabel: optionalString(item, "shareLabel", `${prefix}.shareLabel`),
    note: optionalString(item, "note", `${prefix}.note`),
    highlight: optionalBoolean(item, "highlight", `${prefix}.highlight`),
    tone: optionalEnum(item, "tone", CHART_TONES, `${prefix}.tone`),
  };
}

function parsePriceBreakdownSpec(
  obj: object,
  base: Omit<ChartSpecBase, "kind">,
): PriceBreakdownChartSpec {
  return {
    ...base,
    kind: "price_breakdown",
    totalLabel: requireString(obj, "totalLabel", "totalLabel"),
    totalValue: requireString(obj, "totalValue", "totalValue"),
    unit: optionalString(obj, "unit", "unit"),
    items: requireArray(obj, "items", "items").map((item, idx) =>
      parsePriceBreakdownItem(item, idx),
    ),
    showStackedBar: optionalBoolean(obj, "showStackedBar", "showStackedBar"),
  };
}

function parseTableSpec(obj: object, base: Omit<ChartSpecBase, "kind">): TableChartSpec {
  const columns: TableColumn[] = requireArray(obj, "columns", "columns").map((raw, idx) => {
    const prefix = `columns[${String(idx)}]`;
    const col = requireObject(raw, prefix);
    return {
      label: requireString(col, "label", `${prefix}.label`),
      align: optionalEnum(col, "align", TABLE_ALIGNS, `${prefix}.align`),
      widthRatio: optionalNumber(col, "widthRatio", `${prefix}.widthRatio`),
    };
  });
  const rows: TableRow[] = requireArray(obj, "rows", "rows").map((raw, idx) => {
    const prefix = `rows[${String(idx)}]`;
    const row = requireObject(raw, prefix);
    return {
      cells: requireStringArray(row, "cells", `${prefix}.cells`),
      highlight: optionalBoolean(row, "highlight", `${prefix}.highlight`),
      tone: optionalEnum(row, "tone", CHART_TONES, `${prefix}.tone`),
    };
  });
  return {
    ...base,
    kind: "table",
    columns,
    rows,
    summaryNote: optionalString(obj, "summaryNote", "summaryNote"),
  };
}

export function parseChartSpec(value: unknown): ChartSpec {
  const obj = requireObject(value, "spec");
  const kind = requireString(obj, "kind", "kind");
  const base = parseBaseFields(obj);
  if (kind === "quadrant") {
    return parseQuadrantSpec(obj, base);
  }
  if (kind === "unfair_ranking") {
    return parseRankingSpec(obj, base);
  }
  if (kind === "before_after") {
    return parseBeforeAfterSpec(obj, base);
  }
  if (kind === "price_breakdown") {
    return parsePriceBreakdownSpec(obj, base);
  }
  if (kind === "table") {
    return parseTableSpec(obj, base);
  }
  if (kind === "field_guide_slide") {
    return parseFieldGuideSlideSpec(obj, base);
  }
  throw new Error(
    `Invalid ChartSpec: unsupported kind "${kind}". Expected quadrant, unfair_ranking, before_after, price_breakdown, table, or field_guide_slide.`,
  );
}
