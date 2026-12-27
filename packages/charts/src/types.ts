export const CHART_DIMENSION_PX = 2000;
export const FIELD_GUIDE_PORTRAIT_WIDTH_PX = 1600;
export const FIELD_GUIDE_PORTRAIT_HEIGHT_PX = 2000;

export const DEFAULT_CHART_DISCLAIMER = "Based on vibes and lived receipts. Not advice.";

export type ChartKind =
  | "quadrant"
  | "unfair_ranking"
  | "before_after"
  | "price_breakdown"
  | "table"
  | "field_guide_slide";

export type FieldGuideAspectRatio = "1:1" | "4:5";
export type FieldGuideVariant = "cover" | "rule";
export type FieldGuideVisualKind = "bars" | "comparison" | "flow" | "callout";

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

export interface FieldGuidePipelineStep {
  readonly label: string;
  readonly detail?: string;
  readonly highlight?: boolean;
}

export interface FieldGuideTocItem {
  readonly number: string;
  readonly label: string;
}

export interface FieldGuideDataRow {
  readonly label: string;
  readonly value: string;
  readonly highlight?: boolean;
}

export interface FieldGuideFixStep {
  readonly title: string;
  readonly detail: string;
}

export interface FieldGuideVisualBar {
  readonly label: string;
  readonly valueLabel: string;
  readonly score: number;
  readonly accent?: boolean;
}

export interface FieldGuideVisualComparison {
  readonly leftLabel: string;
  readonly leftValue: string;
  readonly leftSub?: string;
  readonly rightLabel: string;
  readonly rightValue: string;
  readonly rightSub?: string;
}

export interface FieldGuideVisualFlowNode {
  readonly label: string;
  readonly sub?: string;
  readonly accent?: boolean;
}

export interface FieldGuideVisualCallout {
  readonly badge?: string;
  readonly stat: string;
  readonly caption: string;
}

export interface FieldGuideVisualBlock {
  readonly kind: FieldGuideVisualKind;
  readonly caption?: string;
  readonly bars?: readonly FieldGuideVisualBar[];
  readonly comparison?: FieldGuideVisualComparison;
  readonly flow?: readonly FieldGuideVisualFlowNode[];
  readonly callout?: FieldGuideVisualCallout;
}

export interface FieldGuideSlideChartSpec extends ChartSpecBase {
  readonly kind: "field_guide_slide";
  readonly variant: FieldGuideVariant;
  readonly aspectRatio?: FieldGuideAspectRatio;
  readonly eyebrow: string;
  readonly accentPhrase?: string;
  readonly slideNumber: number;
  readonly totalSlides: number;
  readonly editionTag?: string;
  readonly pipelineSteps?: readonly FieldGuidePipelineStep[];
  readonly summaryParagraphs?: readonly string[];
  readonly tocHeading?: string;
  readonly tocItems?: readonly FieldGuideTocItem[];
  readonly ruleNumber?: string;
  readonly problemQuote?: string;
  readonly visual?: FieldGuideVisualBlock;
  readonly mistakeHeading?: string;
  readonly mistakeBody?: string;
  readonly dataHeading?: string;
  readonly dataRows?: readonly FieldGuideDataRow[];
  readonly proofNote?: string;
  readonly fixLabel?: string;
  readonly fixThesis?: string;
  readonly fixSteps?: readonly FieldGuideFixStep[];
}

export type ChartSpec =
  | QuadrantChartSpec
  | UnfairRankingChartSpec
  | BeforeAfterChartSpec
  | PriceBreakdownChartSpec
  | TableChartSpec
  | FieldGuideSlideChartSpec;

export function isSupportedChartDimensions(
  width: number | undefined,
  height: number | undefined,
): boolean {
  if (width === CHART_DIMENSION_PX && height === CHART_DIMENSION_PX) {
    return true;
  }
  return width === FIELD_GUIDE_PORTRAIT_WIDTH_PX && height === FIELD_GUIDE_PORTRAIT_HEIGHT_PX;
}

export function getChartDimensions(spec: ChartSpec): {
  readonly width: number;
  readonly height: number;
} {
  if (spec.kind === "field_guide_slide" && spec.aspectRatio === "4:5") {
    return {
      width: FIELD_GUIDE_PORTRAIT_WIDTH_PX,
      height: FIELD_GUIDE_PORTRAIT_HEIGHT_PX,
    };
  }
  return {
    width: CHART_DIMENSION_PX,
    height: CHART_DIMENSION_PX,
  };
}
