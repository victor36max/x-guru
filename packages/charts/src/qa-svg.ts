import type { ChartQaIssue } from "./qa-spec.js";
import { normalizeWatermarkHandle } from "./text-utils.js";
import { MIN_FOOTNOTE_FONT_PX, MIN_MOBILE_LABEL_FONT_PX } from "./tokens.js";
import { CHART_DIMENSION_PX } from "./types.js";

export interface SvgAuditReport {
  readonly ok: boolean;
  readonly width: number | undefined;
  readonly height: number | undefined;
  readonly viewBox: string | undefined;
  readonly hasWatermark: boolean;
  readonly hasDisclaimer: boolean;
  readonly minFontSizePx: number | undefined;
  readonly issues: readonly ChartQaIssue[];
}

function parseNumericAttr(svg: string, attrName: string): number | undefined {
  const regex = new RegExp(`<svg[^>]*\\b${attrName}="(\\d+(?:\\.\\d+)?)"`, "u");
  const match = regex.exec(svg);
  if (match === null || match[1] === undefined) {
    return undefined;
  }
  const value = Number(match[1]);
  return Number.isFinite(value) ? value : undefined;
}

function findMinFontSizePx(svg: string): number | undefined {
  let minFontSizePx: number | undefined;
  for (const match of svg.matchAll(/\bfont-size="(\d+(?:\.\d+)?)"/gu)) {
    const raw = match[1];
    const parsed = raw === undefined ? Number.NaN : Number(raw);
    if (Number.isFinite(parsed) && (minFontSizePx === undefined || parsed < minFontSizePx)) {
      minFontSizePx = parsed;
    }
  }
  return minFontSizePx;
}

function auditSvgWatermarkAndDisclaimer(
  svg: string,
  issues: ChartQaIssue[],
  options?: { readonly expectedWatermark?: string; readonly requireDisclaimer?: boolean },
): { readonly hasWatermark: boolean; readonly hasDisclaimer: boolean } {
  const hasWatermark = svg.includes('data-role="watermark"');
  if (!hasWatermark) {
    issues.push({
      code: "MISSING_WATERMARK_NODE",
      severity: "error",
      message: "Rendered SVG is missing the mandatory corner watermark node.",
    });
  } else if (options?.expectedWatermark !== undefined) {
    const expected = normalizeWatermarkHandle(options.expectedWatermark);
    if (!svg.includes(expected)) {
      issues.push({
        code: "WATERMARK_MISMATCH",
        severity: "error",
        message: `Rendered SVG watermark does not include expected handle "${expected}".`,
      });
    }
  }

  const hasDisclaimer = svg.includes('data-role="disclaimer"');
  if (options?.requireDisclaimer === true && !hasDisclaimer) {
    issues.push({
      code: "MISSING_DISCLAIMER_NODE",
      severity: "error",
      message: "Rendered SVG is missing the requested disclaimer node.",
    });
  }
  return { hasWatermark, hasDisclaimer };
}

export function auditRenderedSvg(
  svg: string,
  options?: { readonly expectedWatermark?: string; readonly requireDisclaimer?: boolean },
): SvgAuditReport {
  const issues: ChartQaIssue[] = [];
  const width = parseNumericAttr(svg, "width");
  const height = parseNumericAttr(svg, "height");
  const viewBox = /<svg[^>]*\bviewBox="([^"]+)"/u.exec(svg)?.[1];
  const expectedViewBox = `0 0 ${String(CHART_DIMENSION_PX)} ${String(CHART_DIMENSION_PX)}`;

  if (width !== CHART_DIMENSION_PX || height !== CHART_DIMENSION_PX) {
    issues.push({
      code: "INVALID_DIMENSIONS",
      severity: "error",
      message: `SVG dimensions must be ${String(CHART_DIMENSION_PX)}x${String(CHART_DIMENSION_PX)}px (got ${String(width)}x${String(height)}).`,
    });
  }
  if (viewBox !== expectedViewBox) {
    issues.push({
      code: "INVALID_VIEWBOX",
      severity: "error",
      message: `SVG viewBox must be "${expectedViewBox}" (got "${String(viewBox)}").`,
    });
  }

  const { hasWatermark, hasDisclaimer } = auditSvgWatermarkAndDisclaimer(svg, issues, options);
  const minFontSizePx = findMinFontSizePx(svg);
  if (minFontSizePx !== undefined && minFontSizePx < MIN_FOOTNOTE_FONT_PX) {
    issues.push({
      code: "FONT_TOO_SMALL",
      severity: "error",
      message: `Minimum font size ${String(minFontSizePx)}px is below the ${String(MIN_FOOTNOTE_FONT_PX)}px iOS legibility floor (labels should stay >= ${String(MIN_MOBILE_LABEL_FONT_PX)}px).`,
    });
  }

  return {
    ok: !issues.some((issue) => issue.severity === "error"),
    width,
    height,
    viewBox,
    hasWatermark,
    hasDisclaimer,
    minFontSizePx,
    issues,
  };
}
