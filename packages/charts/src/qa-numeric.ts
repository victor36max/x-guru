import type {
  BeforeAfterChartSpec,
  BeforeAfterPanel,
  ChartSpec,
  PriceBreakdownChartSpec,
  QuadrantChartSpec,
  TableChartSpec,
  UnfairRankingChartSpec,
} from "./types.js";

export interface NumericQaItem {
  readonly field: string;
  readonly label: string;
  readonly rawValue: string;
}

function containsNumber(text: string): boolean {
  return /\d/u.test(text);
}

function pushIfNumeric(
  items: NumericQaItem[],
  field: string,
  label: string,
  value: string | undefined,
): void {
  if (value !== undefined && containsNumber(value)) {
    items.push({ field, label, rawValue: value });
  }
}

function extractQuadrantNumbers(spec: QuadrantChartSpec): NumericQaItem[] {
  const items: NumericQaItem[] = [];
  pushIfNumeric(items, "xAxis.leftLabel", "X-axis left label", spec.xAxis.leftLabel);
  pushIfNumeric(items, "xAxis.rightLabel", "X-axis right label", spec.xAxis.rightLabel);
  pushIfNumeric(items, "yAxis.topLabel", "Y-axis top label", spec.yAxis.topLabel);
  pushIfNumeric(items, "yAxis.bottomLabel", "Y-axis bottom label", spec.yAxis.bottomLabel);
  if (spec.quadrantLabels !== undefined) {
    pushIfNumeric(items, "quadrantLabels.topLeft", "Top-left zone", spec.quadrantLabels.topLeft);
    pushIfNumeric(items, "quadrantLabels.topRight", "Top-right zone", spec.quadrantLabels.topRight);
    pushIfNumeric(
      items,
      "quadrantLabels.bottomLeft",
      "Bottom-left zone",
      spec.quadrantLabels.bottomLeft,
    );
    pushIfNumeric(
      items,
      "quadrantLabels.bottomRight",
      "Bottom-right zone",
      spec.quadrantLabels.bottomRight,
    );
  }
  for (const point of spec.points) {
    items.push({
      field: `points.${point.id}`,
      label: point.label,
      rawValue: `(${String(point.x)}, ${String(point.y)})`,
    });
    pushIfNumeric(items, `points.${point.id}.badge`, `${point.label} badge`, point.badge);
  }
  return items;
}

function extractRankingNumbers(spec: UnfairRankingChartSpec): NumericQaItem[] {
  const items: NumericQaItem[] = [];
  pushIfNumeric(items, "metricLabel", "Metric label", spec.metricLabel);
  for (const [idx, item] of spec.items.entries()) {
    const valuePart = item.valueLabel === undefined ? "" : ` — ${item.valueLabel}`;
    const scorePart = item.score === undefined ? "" : ` [score ${String(item.score)}]`;
    items.push({
      field: `items[${String(idx)}]`,
      label: `#${String(item.rank)} ${item.label}`,
      rawValue: `${String(item.rank)}${valuePart}${scorePart}`,
    });
    pushIfNumeric(
      items,
      `items[${String(idx)}].note`,
      `#${String(item.rank)} ${item.label} note`,
      item.note,
    );
  }
  return items;
}

function extractBeforeAfterPanelNumbers(
  panel: BeforeAfterPanel,
  side: "before" | "after",
  items: NumericQaItem[],
): void {
  const sideLabel = side === "before" ? "Before" : "After";
  pushIfNumeric(items, `${side}.label`, `${sideLabel} label`, panel.label);
  items.push({ field: `${side}.date`, label: `${panel.label} date`, rawValue: panel.date });
  pushIfNumeric(items, `${side}.headline`, `${panel.label} headline`, panel.headline);
  for (const [idx, point] of panel.points.entries()) {
    pushIfNumeric(
      items,
      `${side}.points[${String(idx)}]`,
      `${panel.label} point ${String(idx + 1)}`,
      point,
    );
  }
}

function extractBeforeAfterNumbers(spec: BeforeAfterChartSpec): NumericQaItem[] {
  const items: NumericQaItem[] = [];
  extractBeforeAfterPanelNumbers(spec.before, "before", items);
  extractBeforeAfterPanelNumbers(spec.after, "after", items);
  pushIfNumeric(items, "deltaBadge", "Delta badge", spec.deltaBadge);
  pushIfNumeric(items, "takeaway", "Takeaway", spec.takeaway);
  return items;
}

function extractPriceBreakdownNumbers(spec: PriceBreakdownChartSpec): NumericQaItem[] {
  const items: NumericQaItem[] = [];
  pushIfNumeric(items, "totalLabel", "Total label", spec.totalLabel);
  items.push({ field: "totalValue", label: spec.totalLabel, rawValue: spec.totalValue });
  pushIfNumeric(items, "unit", "Breakdown unit", spec.unit);
  for (const [idx, item] of spec.items.entries()) {
    items.push({
      field: `items[${String(idx)}]`,
      label: item.label,
      rawValue: `${item.formattedValue} (amount=${String(item.amount)})`,
    });
    pushIfNumeric(
      items,
      `items[${String(idx)}].shareLabel`,
      `${item.label} share`,
      item.shareLabel,
    );
    pushIfNumeric(items, `items[${String(idx)}].note`, `${item.label} note`, item.note);
  }
  return items;
}

function extractTableNumbers(spec: TableChartSpec): NumericQaItem[] {
  const items: NumericQaItem[] = [];
  for (const [colIdx, col] of spec.columns.entries()) {
    pushIfNumeric(
      items,
      `columns[${String(colIdx)}].label`,
      `Column ${String(colIdx + 1)} header`,
      col.label,
    );
  }
  for (const [rowIdx, row] of spec.rows.entries()) {
    for (const [colIdx, cell] of row.cells.entries()) {
      const colLabel = spec.columns[colIdx]?.label ?? `Col ${String(colIdx + 1)}`;
      pushIfNumeric(
        items,
        `rows[${String(rowIdx)}].cells[${String(colIdx)}]`,
        `${colLabel} (row ${String(rowIdx + 1)})`,
        cell,
      );
    }
  }
  pushIfNumeric(items, "summaryNote", "Summary note", spec.summaryNote);
  return items;
}

function extractTemplateNumbers(spec: ChartSpec): NumericQaItem[] {
  switch (spec.kind) {
    case "quadrant": {
      return extractQuadrantNumbers(spec);
    }
    case "unfair_ranking": {
      return extractRankingNumbers(spec);
    }
    case "before_after": {
      return extractBeforeAfterNumbers(spec);
    }
    case "price_breakdown": {
      return extractPriceBreakdownNumbers(spec);
    }
    case "table": {
      return extractTableNumbers(spec);
    }
    default: {
      const unreachable: never = spec;
      throw new Error(`Unsupported chart spec: ${String(unreachable)}`);
    }
  }
}

/**
 * Extracts every numeric claim, date, coordinate, or formatted amount for human QA sign-off
 * (Ch 16: "~2% / every 50th chart numeric error warning — check every number because your name is on it").
 */
export function extractNumericQaItems(spec: ChartSpec): readonly NumericQaItem[] {
  const items: NumericQaItem[] = [];
  pushIfNumeric(items, "title", "Chart Title", spec.title);
  pushIfNumeric(items, "subtitle", "Chart Subtitle", spec.subtitle);
  items.push(...extractTemplateNumbers(spec));
  return items;
}
