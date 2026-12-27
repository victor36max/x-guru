import { renderBeforeAfterSvg } from "./templates/before-after.js";
import { renderFieldGuideSlideSvg } from "./templates/field-guide.js";
import { renderPriceBreakdownSvg } from "./templates/price-breakdown.js";
import { renderQuadrantSvg } from "./templates/quadrant.js";
import { renderTableSvg } from "./templates/table.js";
import { renderUnfairRankingSvg } from "./templates/unfair-ranking.js";
import type { ChartSpec } from "./types.js";

export function renderChartSvg(spec: ChartSpec): string {
  switch (spec.kind) {
    case "quadrant": {
      return renderQuadrantSvg(spec);
    }
    case "unfair_ranking": {
      return renderUnfairRankingSvg(spec);
    }
    case "before_after": {
      return renderBeforeAfterSvg(spec);
    }
    case "price_breakdown": {
      return renderPriceBreakdownSvg(spec);
    }
    case "table": {
      return renderTableSvg(spec);
    }
    case "field_guide_slide": {
      return renderFieldGuideSlideSvg(spec);
    }
    default: {
      const unreachable: never = spec;
      throw new Error(`Unsupported chart spec: ${String(unreachable)}`);
    }
  }
}
