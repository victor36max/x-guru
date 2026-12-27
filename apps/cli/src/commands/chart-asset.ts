import {
  serializeFieldGuideVisualItems,
  type BeforeAfterChartSpec,
  type ChartSpec,
  type PriceBreakdownChartSpec,
  type QuadrantChartSpec,
  type TableChartSpec,
  type UnfairRankingChartSpec,
} from "@x-guru/charts";
import type { VisualAssetSpec } from "@x-guru/core/db";

function baseVisualSpec(spec: ChartSpec): Pick<VisualAssetSpec, "subtitle" | "theme"> {
  const theme: VisualAssetSpec["theme"] =
    spec.theme === "porcelain" ? "porcelain_white" : "midnight_enamel";
  return spec.subtitle === undefined ? { theme } : { subtitle: spec.subtitle, theme };
}

function toQuadrantAssetSpec(spec: QuadrantChartSpec): VisualAssetSpec {
  return {
    ...baseVisualSpec(spec),
    axisXLabel: `${spec.xAxis.leftLabel} <-> ${spec.xAxis.rightLabel}`,
    axisYLabel: `${spec.yAxis.bottomLabel} <-> ${spec.yAxis.topLabel}`,
    items: spec.points.map((point) => ({
      id: point.id,
      label: point.label,
      x: point.x,
      y: point.y,
      badge: point.badge ?? null,
      debatable: point.debatable === true,
      tone: point.tone ?? null,
    })),
  };
}

function toRankingAssetSpec(spec: UnfairRankingChartSpec): VisualAssetSpec {
  return {
    ...baseVisualSpec(spec),
    items: spec.items.map((item) => ({
      rank: item.rank,
      label: item.label,
      valueLabel: item.valueLabel ?? null,
      score: item.score ?? null,
      note: item.note ?? null,
      debatable: item.debatable === true,
      tone: item.tone ?? null,
    })),
  };
}

function toBeforeAfterAssetSpec(spec: BeforeAfterChartSpec): VisualAssetSpec {
  return {
    ...baseVisualSpec(spec),
    items: [
      {
        side: "before",
        label: spec.before.label,
        date: spec.before.date,
        headline: spec.before.headline,
        points: spec.before.points.join(" | "),
        tone: spec.before.tone ?? null,
      },
      {
        side: "after",
        label: spec.after.label,
        date: spec.after.date,
        headline: spec.after.headline,
        points: spec.after.points.join(" | "),
        deltaBadge: spec.deltaBadge ?? null,
        takeaway: spec.takeaway ?? null,
        tone: spec.after.tone ?? null,
      },
    ],
  };
}

function toPriceBreakdownAssetSpec(spec: PriceBreakdownChartSpec): VisualAssetSpec {
  return {
    ...baseVisualSpec(spec),
    items: spec.items.map((item) => ({
      label: item.label,
      amount: item.amount,
      formattedValue: item.formattedValue,
      shareLabel: item.shareLabel ?? null,
      note: item.note ?? null,
      highlight: item.highlight === true,
      tone: item.tone ?? null,
      totalLabel: spec.totalLabel,
      totalValue: spec.totalValue,
    })),
  };
}

function toTableAssetSpec(spec: TableChartSpec): VisualAssetSpec {
  return {
    ...baseVisualSpec(spec),
    items: spec.rows.map((row, rowIndex) => {
      const record: Record<string, string | number | boolean | null> = {
        rowIndex,
        highlight: row.highlight === true,
        tone: row.tone ?? null,
      };
      for (const [colIdx, col] of spec.columns.entries()) {
        record[col.label] = row.cells[colIdx] ?? null;
      }
      return record;
    }),
  };
}

export function toVisualAssetSpec(spec: ChartSpec): VisualAssetSpec {
  if (spec.kind === "quadrant") {
    return toQuadrantAssetSpec(spec);
  }
  if (spec.kind === "unfair_ranking") {
    return toRankingAssetSpec(spec);
  }
  if (spec.kind === "before_after") {
    return toBeforeAfterAssetSpec(spec);
  }
  if (spec.kind === "price_breakdown") {
    return toPriceBreakdownAssetSpec(spec);
  }
  if (spec.kind === "field_guide_slide") {
    return {
      ...baseVisualSpec(spec),
      items: serializeFieldGuideVisualItems(spec),
    };
  }
  return toTableAssetSpec(spec);
}
