export const CHART_DIMENSION_PX = 2000;

export const DEFAULT_CHART_DISCLAIMER = "Based on vibes and lived receipts. Not advice.";

export type ChartKind =
  | "quadrant"
  | "unfair_ranking"
  | "before_after"
  | "price_breakdown"
  | "table";

export type ChartThemeMode = "midnight" | "porcelain";

export type ChartTone = "neutral" | "cobalt" | "green" | "amber" | "scarlet";

export type WatermarkPosition = "top-right" | "top-left";

export interface SlideIndicator {
  readonly current: number;
  readonly total: number;
}

export interface ChartSpecBase {
  readonly kind: ChartKind;
  readonly title: string;
  readonly subtitle?: string;
  readonly watermarkHandle: string;
  readonly watermarkPosition?: WatermarkPosition;
  readonly disclaimer?: string;
  readonly includeDefaultDisclaimer?: boolean;
  readonly theme?: ChartThemeMode;
  readonly slideIndicator?: SlideIndicator;
}

export interface QuadrantAxisLabels {
  readonly leftLabel: string;
  readonly rightLabel: string;
}

export interface QuadrantYAxisLabels {
  readonly topLabel: string;
  readonly bottomLabel: string;
}

export interface QuadrantZoneLabels {
  readonly topLeft?: string;
  readonly topRight?: string;
  readonly bottomLeft?: string;
  readonly bottomRight?: string;
}

export interface QuadrantPoint {
  readonly id: string;
  readonly label: string;
  /** Horizontal coordinate from -100 (left) to 100 (right). */
  readonly x: number;
  /** Vertical coordinate from -100 (bottom) to 100 (top). */
  readonly y: number;
  readonly badge?: string;
  /** Marks intentionally spicy/arguable placements with Signal Amber emphasis. */
  readonly debatable?: boolean;
  readonly tone?: ChartTone;
}

export interface QuadrantChartSpec extends ChartSpecBase {
  readonly kind: "quadrant";
  readonly xAxis: QuadrantAxisLabels;
  readonly yAxis: QuadrantYAxisLabels;
  readonly quadrantLabels?: QuadrantZoneLabels;
  readonly points: readonly QuadrantPoint[];
}

export interface RankingItem {
  readonly rank: number | string;
  readonly label: string;
  readonly valueLabel?: string;
  /** Optional proportional bar fill percentage from 0 to 100. */
  readonly score?: number;
  readonly note?: string;
  readonly debatable?: boolean;
  readonly tone?: ChartTone;
}

export interface UnfairRankingChartSpec extends ChartSpecBase {
  readonly kind: "unfair_ranking";
  readonly metricLabel?: string;
  readonly items: readonly RankingItem[];
}

export interface BeforeAfterPanel {
  readonly label: string;
  readonly date: string;
  readonly headline: string;
  readonly points: readonly string[];
  readonly tone?: ChartTone;
}

export interface BeforeAfterChartSpec extends ChartSpecBase {
  readonly kind: "before_after";
  readonly before: BeforeAfterPanel;
  readonly after: BeforeAfterPanel;
  readonly deltaBadge?: string;
  readonly takeaway?: string;
}

export interface PriceBreakdownItem {
  readonly label: string;
  readonly amount: number;
  readonly formattedValue: string;
  readonly shareLabel?: string;
  readonly note?: string;
  readonly highlight?: boolean;
  readonly tone?: ChartTone;
}

export interface PriceBreakdownChartSpec extends ChartSpecBase {
  readonly kind: "price_breakdown";
  readonly totalLabel: string;
  readonly totalValue: string;
  readonly unit?: string;
  readonly items: readonly PriceBreakdownItem[];
  readonly showStackedBar?: boolean;
}

export type TableColumnAlign = "left" | "center" | "right";

export interface TableColumn {
  readonly label: string;
  readonly align?: TableColumnAlign;
  readonly widthRatio?: number;
}

export interface TableRow {
  readonly cells: readonly string[];
  readonly highlight?: boolean;
  readonly tone?: ChartTone;
}

export interface TableChartSpec extends ChartSpecBase {
  readonly kind: "table";
  readonly columns: readonly TableColumn[];
  readonly rows: readonly TableRow[];
  readonly summaryNote?: string;
}

export type ChartSpec =
  | QuadrantChartSpec
  | UnfairRankingChartSpec
  | BeforeAfterChartSpec
  | PriceBreakdownChartSpec
  | TableChartSpec;
