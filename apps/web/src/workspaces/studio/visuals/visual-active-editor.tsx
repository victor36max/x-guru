import type { ChartSpec } from "@x-guru/charts";
import { FieldGuideSlideEditor } from "./visual-field-guide-editor";
import { PriceBreakdownEditor, TableChartEditor } from "./visual-price-table-editors";
import { VisualQuadrantEditor } from "./visual-quadrant-stage";
import { BeforeAfterEditor, UnfairRankingEditor } from "./visual-template-editors";

export function ActiveTemplateEditor({
  spec,
  activePostId,
  onChangeSpec,
}: {
  readonly spec: ChartSpec;
  readonly activePostId: string | null;
  readonly onChangeSpec: (next: ChartSpec) => void;
}) {
  switch (spec.kind) {
    case "quadrant": {
      return <VisualQuadrantEditor onChange={onChangeSpec} spec={spec} />;
    }
    case "unfair_ranking": {
      return <UnfairRankingEditor onChange={onChangeSpec} spec={spec} />;
    }
    case "before_after": {
      return <BeforeAfterEditor onChange={onChangeSpec} spec={spec} />;
    }
    case "price_breakdown": {
      return <PriceBreakdownEditor onChange={onChangeSpec} spec={spec} />;
    }
    case "table": {
      return <TableChartEditor onChange={onChangeSpec} spec={spec} />;
    }
    case "field_guide_slide": {
      return (
        <FieldGuideSlideEditor activePostId={activePostId} onChange={onChangeSpec} spec={spec} />
      );
    }
  }
}
