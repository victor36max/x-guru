import type {
  BeforeAfterChartSpec,
  BeforeAfterPanel,
  ChartSpec,
  FieldGuideSlideChartSpec,
  FieldGuideVisualBlock,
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

function extractComparisonAndCalloutNumbers(
  visual: FieldGuideVisualBlock,
  items: NumericQaItem[],
): void {
  if (visual.comparison !== undefined) {
    const c = visual.comparison;
    pushIfNumeric(items, "visual.comparison.leftValue", c.leftLabel, c.leftValue);
    pushIfNumeric(items, "visual.comparison.leftSub", `${c.leftLabel} note`, c.leftSub);
    pushIfNumeric(items, "visual.comparison.rightValue", c.rightLabel, c.rightValue);
    pushIfNumeric(items, "visual.comparison.rightSub", `${c.rightLabel} note`, c.rightSub);
  }
  if (visual.callout !== undefined) {
    pushIfNumeric(items, "visual.callout.stat", "Callout stat", visual.callout.stat);
    pushIfNumeric(items, "visual.callout.caption", "Callout caption", visual.callout.caption);
  }
}

function extractFieldGuideVisualNumbers(
  visual: FieldGuideVisualBlock | undefined,
  items: NumericQaItem[],
): void {
  if (visual === undefined) {
    return;
  }
  pushIfNumeric(items, "visual.caption", "Visual caption", visual.caption);
  for (const [idx, bar] of (visual.bars ?? []).entries()) {
    pushIfNumeric(items, `visual.bars[${String(idx)}].label`, bar.label, bar.label);
    pushIfNumeric(
      items,
      `visual.bars[${String(idx)}].valueLabel`,
      `${bar.label} value`,
      bar.valueLabel,
    );
  }
  for (const [idx, node] of (visual.flow ?? []).entries()) {
    pushIfNumeric(items, `visual.flow[${String(idx)}].label`, node.label, node.label);
    pushIfNumeric(items, `visual.flow[${String(idx)}].sub`, `${node.label} sub`, node.sub);
  }
  extractComparisonAndCalloutNumbers(visual, items);
}

function extractFieldGuideNumbers(spec: FieldGuideSlideChartSpec): NumericQaItem[] {
  const items: NumericQaItem[] = [];
  pushIfNumeric(items, "eyebrow", "Eyebrow", spec.eyebrow);
  pushIfNumeric(items, "editionTag", "Edition tag", spec.editionTag);
  pushIfNumeric(items, "accentPhrase", "Accent phrase", spec.accentPhrase);
  pushIfNumeric(items, "problemQuote", "Problem quote", spec.problemQuote);
  pushIfNumeric(items, "mistakeBody", "The mistake", spec.mistakeBody);
  pushIfNumeric(items, "proofNote", "Proof note", spec.proofNote);
  pushIfNumeric(items, "fixThesis", "THE FIX thesis", spec.fixThesis);
  for (const [idx, step] of (spec.pipelineSteps ?? []).entries()) {
    pushIfNumeric(items, `pipelineSteps[${String(idx)}].label`, step.label, step.label);
    pushIfNumeric(
      items,
      `pipelineSteps[${String(idx)}].detail`,
      `${step.label} detail`,
      step.detail,
    );
  }
  for (const [idx, para] of (spec.summaryParagraphs ?? []).entries()) {
    pushIfNumeric(items, `summaryParagraphs[${String(idx)}]`, `Summary #${String(idx + 1)}`, para);
  }
  for (const [idx, row] of (spec.dataRows ?? []).entries()) {
    pushIfNumeric(items, `dataRows[${String(idx)}].value`, row.label, row.value);
  }
  for (const [idx, step] of (spec.fixSteps ?? []).entries()) {
    pushIfNumeric(items, `fixSteps[${String(idx)}].title`, `Fix #${String(idx + 1)}`, step.title);
    pushIfNumeric(
      items,
      `fixSteps[${String(idx)}].detail`,
      `Fix #${String(idx + 1)} detail`,
      step.detail,
    );
  }
  extractFieldGuideVisualNumbers(spec.visual, items);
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
    case "field_guide_slide": {
      return extractFieldGuideNumbers(spec);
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
