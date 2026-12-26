export const CHART_DIMENSION_PX = 2000;

export type ChartKind =
  | "quadrant"
  | "unfair_ranking"
  | "before_after"
  | "price_breakdown"
  | "table";

export interface ChartSpecBase {
  readonly kind: ChartKind;
  readonly title: string;
  readonly watermarkHandle: string;
  readonly disclaimer?: string;
}
