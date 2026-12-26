import type { BeforeAfterChartSpec, ChartSpec, TableChartSpec } from "./types.js";

export interface NumericQaItem {
  readonly field: string;
  readonly label: string;
  readonly rawValue: string;
}

function containsNumber(text: string): boolean {
  return /\d/u.test(text);
}

function extractBeforeAfterNumbers(spec: BeforeAfterChartSpec): NumericQaItem[] {
  const items: NumericQaItem[] = [
    { field: "before.date", label: `${spec.before.label} date`, rawValue: spec.before.date },
    { field: "after.date", label: `${spec.after.label} date`, rawValue: spec.after.date },
  ];
  if (containsNumber(spec.before.headline)) {
    items.push({
      field: "before.headline",
      label: `${spec.before.label} headline`,
      rawValue: spec.before.headline,
    });
  }
  if (containsNumber(spec.after.headline)) {
    items.push({
      field: "after.headline",
      label: `${spec.after.label} headline`,
      rawValue: spec.after.headline,
    });
  }
  if (spec.deltaBadge !== undefined && containsNumber(spec.deltaBadge)) {
    items.push({ field: "deltaBadge", label: "Delta badge", rawValue: spec.deltaBadge });
  }
  return items;
}

function extractTableNumbers(spec: TableChartSpec): NumericQaItem[] {
  const items: NumericQaItem[] = [];
  for (const [rowIdx, row] of spec.rows.entries()) {
    for (const [colIdx, cell] of row.cells.entries()) {
      if (containsNumber(cell)) {
        const colLabel = spec.columns[colIdx]?.label ?? `Col ${String(colIdx + 1)}`;
        items.push({
          field: `rows[${String(rowIdx)}].cells[${String(colIdx)}]`,
          label: `${colLabel} (row ${String(rowIdx + 1)})`,
          rawValue: cell,
        });
      }
    }
  }
  return items;
}

function extractTemplateNumbers(spec: ChartSpec): NumericQaItem[] {
  switch (spec.kind) {
    case "quadrant": {
      return spec.points.map((point) => ({
        field: `points.${point.id}`,
        label: point.label,
        rawValue: `(${String(point.x)}, ${String(point.y)})`,
      }));
    }
    case "unfair_ranking": {
      return spec.items.map((item, idx) => {
        const valuePart = item.valueLabel === undefined ? "" : ` — ${item.valueLabel}`;
        const scorePart = item.score === undefined ? "" : ` [score ${String(item.score)}]`;
        return {
          field: `items[${String(idx)}]`,
          label: `#${String(item.rank)} ${item.label}`,
          rawValue: `${String(item.rank)}${valuePart}${scorePart}`,
        };
      });
    }
    case "before_after": {
      return extractBeforeAfterNumbers(spec);
    }
    case "price_breakdown": {
      return [
        { field: "totalValue", label: spec.totalLabel, rawValue: spec.totalValue },
        ...spec.items.map((item, idx) => ({
          field: `items[${String(idx)}]`,
          label: item.label,
          rawValue: `${item.formattedValue} (amount=${String(item.amount)})`,
        })),
      ];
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
  if (containsNumber(spec.title)) {
    items.push({ field: "title", label: "Chart Title", rawValue: spec.title });
  }
  if (spec.subtitle !== undefined && containsNumber(spec.subtitle)) {
    items.push({ field: "subtitle", label: "Chart Subtitle", rawValue: spec.subtitle });
  }
  items.push(...extractTemplateNumbers(spec));
  return items;
}
