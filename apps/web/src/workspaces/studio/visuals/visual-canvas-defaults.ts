import {
  type BeforeAfterChartSpec,
  type ChartKind,
  type ChartSpec,
  type ChartThemeMode,
  DEFAULT_CHART_DISCLAIMER,
  type PriceBreakdownChartSpec,
  type QuadrantChartSpec,
  type TableChartSpec,
  type UnfairRankingChartSpec,
} from "@x-guru/charts";
import type { VisualAssetSpec } from "@x-guru/core";

export interface VisualTemplateOption {
  readonly value: ChartKind;
  readonly label: string;
}

export const VISUAL_TEMPLATE_OPTIONS: readonly VisualTemplateOption[] = [
  { value: "quadrant", label: "2×2 Quadrant Matrix (Drag Pins)" },
  { value: "unfair_ranking", label: "Unfair Ranking Card" },
  { value: "before_after", label: "Before / After Comparison" },
  { value: "price_breakdown", label: "Price / Number Breakdown" },
  { value: "table", label: "Clean Comparison Table" },
];

export const HUMOROUS_DISCLAIMER_PRESETS: readonly string[] = [
  DEFAULT_CHART_DISCLAIMER,
  "Zero peer review. 100% lived receipts. Argue in replies.",
  "Measured on a Tuesday with cold coffee. Not financial advice.",
];

export interface VisualSpecBank {
  readonly quadrant: QuadrantChartSpec;
  readonly unfair_ranking: UnfairRankingChartSpec;
  readonly before_after: BeforeAfterChartSpec;
  readonly price_breakdown: PriceBreakdownChartSpec;
  readonly table: TableChartSpec;
}

function defaultQuadrantSpec(watermarkHandle: string): QuadrantChartSpec {
  return {
    kind: "quadrant",
    title: "Where Solo Builders Spend Their Week",
    subtitle: "Drag pins or mark one debatable placement to spark replies",
    watermarkHandle,
    watermarkPosition: "top-right",
    disclaimer: DEFAULT_CHART_DISCLAIMER,
    theme: "midnight",
    xAxis: { leftLabel: "Looks Busy", rightLabel: "Ships Revenue" },
    yAxis: { topLabel: "High Joy", bottomLabel: "Drains Soul" },
    quadrantLabels: {
      topLeft: "Fun Procrastination",
      topRight: "Compounding Craft",
      bottomLeft: "Pure Busywork",
      bottomRight: "Painful Leverage",
    },
    points: [
      { id: "p-1", label: "Shipping v1", x: 68, y: 62, tone: "green" },
      { id: "p-2", label: "Logo Redesign", x: -72, y: 54, tone: "cobalt" },
      { id: "p-3", label: "Cold Outreach", x: 58, y: -56, debatable: true, tone: "amber" },
      { id: "p-4", label: "Config Yak-Shaving", x: -60, y: -64, tone: "scarlet" },
    ],
  };
}

function defaultRankingSpec(watermarkHandle: string): UnfairRankingChartSpec {
  return {
    kind: "unfair_ranking",
    title: "Unfair Ranking: Hours Wasted Before Launch",
    subtitle: "Ranked by regret per week — tell me #2 is wrong",
    watermarkHandle,
    watermarkPosition: "top-right",
    disclaimer: DEFAULT_CHART_DISCLAIMER,
    theme: "midnight",
    metricLabel: "Regret Index",
    items: [
      {
        rank: 1,
        label: "Dark mode toggle before 1st user",
        valueLabel: "94/100",
        score: 94,
        tone: "scarlet",
      },
      {
        rank: 2,
        label: "Microservices for 12 users",
        valueLabel: "86/100",
        score: 86,
        debatable: true,
        tone: "amber",
      },
      {
        rank: 3,
        label: "Rewriting landing copy 9 times",
        valueLabel: "71/100",
        score: 71,
        tone: "cobalt",
      },
      {
        rank: 4,
        label: "Talking to 5 real buyers",
        valueLabel: "12/100",
        score: 12,
        tone: "green",
      },
    ],
  };
}

function defaultBeforeAfterSpec(watermarkHandle: string): BeforeAfterChartSpec {
  return {
    kind: "before_after",
    title: "Writing for Insiders vs. Strangers",
    subtitle: "Same builder, same week — different framing",
    watermarkHandle,
    watermarkPosition: "top-right",
    disclaimer: DEFAULT_CHART_DISCLAIMER,
    theme: "midnight",
    before: {
      label: "Before",
      date: "Day 1",
      headline: "Excited to announce our new architecture!",
      points: [
        "Opened with company jargon",
        "Buried the lesson on line 6",
        "0 bookmarks, 44 views",
      ],
      tone: "scarlet",
    },
    after: {
      label: "After",
      date: "Day 30",
      headline: "Your SQLite WAL file grows to 12GB when one cursor stays open.",
      points: [
        "Reader is main character on Line 1",
        "Concrete number + 1-min fix",
        "High saves & shares",
      ],
      tone: "green",
    },
    deltaBadge: "5.8x median reach",
    takeaway: "Turn the chair around before you hit Post.",
  };
}

function defaultPriceSpec(watermarkHandle: string): PriceBreakdownChartSpec {
  return {
    kind: "price_breakdown",
    title: "Real Monthly Cost of Running Local-First",
    subtitle: "Concrete receipts beats vague opinions",
    watermarkHandle,
    watermarkPosition: "top-right",
    disclaimer: DEFAULT_CHART_DISCLAIMER,
    theme: "midnight",
    totalLabel: "Total Monthly Cash Burn",
    totalValue: "$38",
    unit: "/mo",
    showStackedBar: true,
    items: [
      { label: "Domain & DNS", amount: 2, formattedValue: "$2", shareLabel: "5%", tone: "cobalt" },
      {
        label: "Single VPS + Backups",
        amount: 12,
        formattedValue: "$12",
        shareLabel: "32%",
        tone: "green",
      },
      {
        label: "Transactional Email",
        amount: 8,
        formattedValue: "$8",
        shareLabel: "21%",
        tone: "cobalt",
      },
      {
        label: "X Premium Subscription",
        amount: 16,
        formattedValue: "$16",
        shareLabel: "42%",
        highlight: true,
        tone: "amber",
      },
    ],
  };
}

function defaultTableSpec(watermarkHandle: string): TableChartSpec {
  return {
    kind: "table",
    title: "Drafts Graveyard vs. 60-Minute Daily Loop",
    subtitle: "Compare behaviors, not intentions",
    watermarkHandle,
    watermarkPosition: "top-right",
    disclaimer: DEFAULT_CHART_DISCLAIMER,
    theme: "midnight",
    columns: [
      { label: "Habit", align: "left" },
      { label: "Drafts Graveyard", align: "left" },
      { label: "Operate Loop", align: "left" },
    ],
    rows: [
      {
        cells: ["Unfinished draft", "Sits 3 weeks", "24h Ship-or-Trash"],
        highlight: true,
        tone: "amber",
      },
      { cells: ["First line", "Write 1, pray", "Write 5, pick #4 or #5"], tone: "cobalt" },
      {
        cells: ["Breakout (>=5x)", "Celebrate & stop", "Ship V2 same day"],
        highlight: true,
        tone: "green",
      },
      { cells: ["External links", "In main post", "Auto-split to Reply #1"], tone: "cobalt" },
    ],
    summaryNote: "Keep rows concise so every cell stays legible on iOS.",
  };
}

export function buildInitialVisualSpecBank(handle: string): VisualSpecBank {
  const cleanHandle = handle.trim().length > 0 ? handle.trim() : "@creator";
  return {
    quadrant: defaultQuadrantSpec(cleanHandle),
    unfair_ranking: defaultRankingSpec(cleanHandle),
    before_after: defaultBeforeAfterSpec(cleanHandle),
    price_breakdown: defaultPriceSpec(cleanHandle),
    table: defaultTableSpec(cleanHandle),
  };
}

function serializeSpecItems(spec: ChartSpec): Record<string, string | number | boolean | null>[] {
  if (spec.kind === "quadrant") {
    return spec.points.map((pt) => ({
      id: pt.id,
      label: pt.label,
      x: pt.x,
      y: pt.y,
      debatable: pt.debatable === true,
    }));
  }
  if (spec.kind === "unfair_ranking") {
    return spec.items.map((i) => ({
      rank: String(i.rank),
      label: i.label,
      score: i.score ?? null,
    }));
  }
  if (spec.kind === "before_after") {
    return [
      { side: "before", date: spec.before.date, headline: spec.before.headline },
      { side: "after", date: spec.after.date, headline: spec.after.headline },
    ];
  }
  if (spec.kind === "price_breakdown") {
    return spec.items.map((i) => ({
      label: i.label,
      amount: i.amount,
      formattedValue: i.formattedValue,
    }));
  }
  return spec.rows.map((row, idx) => ({ rowIndex: idx + 1, cells: row.cells.join(" | ") }));
}

export function serializeChartSpecForDb(spec: ChartSpec): VisualAssetSpec {
  const theme = spec.theme === "porcelain" ? "porcelain_white" : "midnight_enamel";
  const axisXLabel =
    spec.kind === "quadrant"
      ? `${spec.xAxis.leftLabel} <-> ${spec.xAxis.rightLabel}`
      : spec.kind === "unfair_ranking"
        ? spec.metricLabel
        : undefined;
  const axisYLabel =
    spec.kind === "quadrant"
      ? `${spec.yAxis.bottomLabel} <-> ${spec.yAxis.topLabel}`
      : spec.kind === "price_breakdown"
        ? `${spec.totalLabel}: ${spec.totalValue}`
        : undefined;
  return {
    subtitle: spec.subtitle,
    axisXLabel,
    axisYLabel,
    theme,
    items: serializeSpecItems(spec),
  };
}

export function slugifyChartFilename(title: string, kind: ChartKind): string {
  const clean = title
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/gu, "-")
    .replaceAll(/^-+|-+$/gu, "")
    .slice(0, 48);
  return `xguru-${kind}-${clean.length > 0 ? clean : "chart"}-2000x2000.png`;
}

export function toggleChartTheme(current: ChartThemeMode | undefined): ChartThemeMode {
  return current === "porcelain" ? "midnight" : "porcelain";
}
