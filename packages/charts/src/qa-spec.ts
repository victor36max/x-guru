import { extractNumericQaItems, type NumericQaItem } from "./qa-numeric.js";
import { normalizeWatermarkHandle, resolveDisclaimer } from "./text-utils.js";
import type {
  BeforeAfterChartSpec,
  ChartSpec,
  FieldGuideSlideChartSpec,
  PriceBreakdownChartSpec,
  QuadrantChartSpec,
  TableChartSpec,
  UnfairRankingChartSpec,
} from "./types.js";

export type QaSeverity = "error" | "warning";

export interface ChartQaIssue {
  readonly code: string;
  readonly severity: QaSeverity;
  readonly message: string;
}

export interface ChartQaReport {
  readonly ok: boolean;
  readonly normalizedWatermark: string;
  readonly hasDisclaimer: boolean;
  readonly numericItems: readonly NumericQaItem[];
  readonly issues: readonly ChartQaIssue[];
}

function validateQuadrantSpec(spec: QuadrantChartSpec, issues: ChartQaIssue[]): void {
  if (spec.points.length === 0) {
    issues.push({
      code: "EMPTY_QUADRANT_POINTS",
      severity: "error",
      message: "Quadrant charts require at least 1 coordinate point.",
    });
  } else if (!spec.points.some((p) => p.debatable === true)) {
    issues.push({
      code: "NO_DEBATABLE_PIN",
      severity: "warning",
      message:
        "Ch 10 viral format rule: mark at least one pin as debatable so readers spot an arguable placement.",
    });
  }
  for (const point of spec.points) {
    if (point.x < -100 || point.x > 100 || point.y < -100 || point.y > 100) {
      issues.push({
        code: "COORDINATE_OUT_OF_RANGE",
        severity: "warning",
        message: `Point "${point.label}" (${String(point.x)}, ${String(point.y)}) is outside [-100, 100] and will be clamped.`,
      });
    }
  }
}

function validateRankingSpec(spec: UnfairRankingChartSpec, issues: ChartQaIssue[]): void {
  if (spec.items.length === 0) {
    issues.push({
      code: "EMPTY_RANKING_ITEMS",
      severity: "error",
      message: "Unfair Ranking cards require at least 1 ranked item.",
    });
  }
  if (spec.items.length > 8) {
    issues.push({
      code: "TOO_MANY_RANKING_ITEMS",
      severity: "warning",
      message: "More than 8 ranking items will be clipped to preserve iOS mobile legibility.",
    });
  }
}

function validateBeforeAfterSpec(spec: BeforeAfterChartSpec, issues: ChartQaIssue[]): void {
  if (spec.before.date.trim().length === 0 || spec.after.date.trim().length === 0) {
    issues.push({
      code: "MISSING_COMPARISON_DATE",
      severity: "error",
      message: "Before / After cards require explicit dates on both panels.",
    });
  } else if (spec.before.date.trim() === spec.after.date.trim()) {
    issues.push({
      code: "IDENTICAL_COMPARISON_DATES",
      severity: "warning",
      message: "Before and After dates are identical; show real change over time.",
    });
  }
}

function validatePriceBreakdownSpec(spec: PriceBreakdownChartSpec, issues: ChartQaIssue[]): void {
  if (spec.items.length === 0) {
    issues.push({
      code: "EMPTY_BREAKDOWN_ITEMS",
      severity: "error",
      message: "Price / Number Breakdown cards require at least 1 line item.",
    });
  }
  for (const item of spec.items) {
    if (!Number.isFinite(item.amount) || item.amount < 0) {
      issues.push({
        code: "INVALID_BREAKDOWN_AMOUNT",
        severity: "error",
        message: `Line item "${item.label}" has an invalid negative or non-finite amount.`,
      });
    }
  }
}

function validateTableSpec(spec: TableChartSpec, issues: ChartQaIssue[]): void {
  if (spec.columns.length < 2) {
    issues.push({
      code: "TOO_FEW_TABLE_COLUMNS",
      severity: "error",
      message: "Clean Comparison Tables require at least 2 columns.",
    });
  }
  if (spec.rows.length === 0) {
    issues.push({
      code: "EMPTY_TABLE_ROWS",
      severity: "error",
      message: "Clean Comparison Tables require at least 1 data row.",
    });
  }
  for (const [idx, row] of spec.rows.entries()) {
    if (row.cells.length !== spec.columns.length) {
      issues.push({
        code: "ROW_COLUMN_MISMATCH",
        severity: "warning",
        message: `Row ${String(idx + 1)} has ${String(row.cells.length)} cells for ${String(spec.columns.length)} columns.`,
      });
    }
  }
}

function validateFieldGuideSpec(spec: FieldGuideSlideChartSpec, issues: ChartQaIssue[]): void {
  if (spec.eyebrow.trim().length === 0) {
    issues.push({
      code: "EMPTY_FIELD_GUIDE_EYEBROW",
      severity: "error",
      message: "Field Guide slides require a top hairline eyebrow label.",
    });
  }
  if (
    !Number.isInteger(spec.slideNumber) ||
    !Number.isInteger(spec.totalSlides) ||
    spec.slideNumber < 1 ||
    spec.totalSlides < spec.slideNumber
  ) {
    issues.push({
      code: "INVALID_SLIDE_RANGE",
      severity: "error",
      message: `Slide counter ${String(spec.slideNumber)} of ${String(spec.totalSlides)} must satisfy 1 <= slideNumber <= totalSlides.`,
    });
  }
  if (spec.variant === "cover") {
    if ((spec.tocItems ?? []).length === 0) {
      issues.push({
        code: "EMPTY_COVER_TOC",
        severity: "warning",
        message:
          "Cover slides earn more bookmarks when the INSIDE table of contents lists key rules.",
      });
    }
    return;
  }
  if ((spec.mistakeBody?.trim().length ?? 0) === 0 && (spec.fixThesis?.trim().length ?? 0) === 0) {
    issues.push({
      code: "EMPTY_RULE_BODY",
      severity: "warning",
      message: 'Rule slides should include "The mistake" and/or "THE FIX" thesis.',
    });
  }
}

function validateTemplateSpecific(spec: ChartSpec, issues: ChartQaIssue[]): void {
  switch (spec.kind) {
    case "quadrant": {
      validateQuadrantSpec(spec, issues);
      break;
    }
    case "unfair_ranking": {
      validateRankingSpec(spec, issues);
      break;
    }
    case "before_after": {
      validateBeforeAfterSpec(spec, issues);
      break;
    }
    case "price_breakdown": {
      validatePriceBreakdownSpec(spec, issues);
      break;
    }
    case "table": {
      validateTableSpec(spec, issues);
      break;
    }
    case "field_guide_slide": {
      validateFieldGuideSpec(spec, issues);
      break;
    }
  }
}

export function validateChartSpec(spec: ChartSpec): ChartQaReport {
  const issues: ChartQaIssue[] = [];
  const rawHandle = spec.watermarkHandle.trim();
  const normalizedWatermark = normalizeWatermarkHandle(rawHandle);
  const disclaimerText = resolveDisclaimer(spec);

  if (spec.title.trim().length === 0) {
    issues.push({
      code: "EMPTY_TITLE",
      severity: "error",
      message: "Chart title is required for 1-second feed legibility.",
    });
  } else if (spec.title.trim().length > 96) {
    issues.push({
      code: "LONG_TITLE",
      severity: "warning",
      message: "Title exceeds 96 characters and may truncate on 2000x2000 mobile previews.",
    });
  }
  if (rawHandle.length === 0 || rawHandle === "@") {
    issues.push({
      code: "MISSING_WATERMARK",
      severity: "error",
      message: "A non-empty @handle corner watermark is mandatory so charts survive screenshots.",
    });
  }
  if (disclaimerText === undefined) {
    issues.push({
      code: "NO_DISCLAIMER",
      severity: "warning",
      message:
        'Consider adding a humorous small-print disclaimer (e.g. "Based on vibes... Not advice.") to reduce mutes/reports.',
    });
  }

  validateTemplateSpecific(spec, issues);
  return {
    ok: !issues.some((issue) => issue.severity === "error"),
    normalizedWatermark,
    hasDisclaimer: disclaimerText !== undefined,
    numericItems: extractNumericQaItems(spec),
    issues,
  };
}
