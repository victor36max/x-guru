import type { ChartQaIssue } from "./qa-spec.js";
import { normalizeWatermarkHandle, unescapeXml } from "./text-utils.js";
import { MIN_FOOTNOTE_FONT_PX, MIN_MOBILE_LABEL_FONT_PX } from "./tokens.js";
import {
  CHART_DIMENSION_PX,
  FIELD_GUIDE_PORTRAIT_HEIGHT_PX,
  FIELD_GUIDE_PORTRAIT_WIDTH_PX,
} from "./types.js";

export interface SvgAuditReport {
  readonly ok: boolean;
  readonly width: number | undefined;
  readonly height: number | undefined;
  readonly viewBox: string | undefined;
  readonly hasWatermark: boolean;
  readonly watermarkHandle: string | undefined;
  readonly hasDisclaimer: boolean;
  readonly minFontSizePx: number | undefined;
  readonly issues: readonly ChartQaIssue[];
}

const WATERMARK_GROUP_REGEX = /<g\b([^>]*\bdata-role="watermark"[^>]*)>([\s\S]*?)<\/g>/u;

export function extractWatermarkFromSvg(svg: string): string | undefined {
  const groupMatch = WATERMARK_GROUP_REGEX.exec(svg);
  if (groupMatch === null) {
    return undefined;
  }
  const attrs = groupMatch[1] ?? "";
  const inner = groupMatch[2] ?? "";
  const dataHandleMatch = /\bdata-handle="([^"]+)"/u.exec(attrs);
  if (dataHandleMatch?.[1] !== undefined) {
    const decoded = unescapeXml(dataHandleMatch[1]).trim();
    return decoded.length > 0 ? decoded : undefined;
  }
  const textMatch = /<text\b[^>]*>([\s\S]*?)<\/text>/u.exec(inner);
  if (textMatch?.[1] === undefined) {
    return undefined;
  }
  const stripped = unescapeXml(textMatch[1].replaceAll(/<[^>]+>/gu, "")).trim();
  return stripped.length > 0 ? stripped : undefined;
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
): {
  readonly hasWatermark: boolean;
  readonly watermarkHandle: string | undefined;
  readonly hasDisclaimer: boolean;
} {
  const hasWatermark = WATERMARK_GROUP_REGEX.test(svg);
  const watermarkHandle = hasWatermark ? extractWatermarkFromSvg(svg) : undefined;
  if (!hasWatermark) {
    issues.push({
      code: "MISSING_WATERMARK_NODE",
      severity: "error",
      message: "Rendered SVG is missing the mandatory corner watermark node.",
    });
  } else if (options?.expectedWatermark !== undefined) {
    const expected = normalizeWatermarkHandle(options.expectedWatermark);
    const actual =
      watermarkHandle === undefined ? undefined : normalizeWatermarkHandle(watermarkHandle);
    if (actual !== expected) {
      issues.push({
        code: "WATERMARK_MISMATCH",
        severity: "error",
        message: `Rendered SVG watermark "${actual ?? "(empty)"}" does not match expected handle "${expected}".`,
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
  return { hasWatermark, watermarkHandle, hasDisclaimer };
}

function isSupportedChartSize(width: number | undefined, height: number | undefined): boolean {
  if (width === CHART_DIMENSION_PX && height === CHART_DIMENSION_PX) {
    return true;
  }
  return width === FIELD_GUIDE_PORTRAIT_WIDTH_PX && height === FIELD_GUIDE_PORTRAIT_HEIGHT_PX;
}

function auditSvgDimensions(
  svg: string,
  issues: ChartQaIssue[],
): {
  readonly width: number | undefined;
  readonly height: number | undefined;
  readonly viewBox: string | undefined;
} {
  const width = parseNumericAttr(svg, "width");
  const height = parseNumericAttr(svg, "height");
  const viewBox = /<svg[^>]*\bviewBox="([^"]+)"/u.exec(svg)?.[1];
  const validSize = isSupportedChartSize(width, height);
  const expectedViewBox =
    validSize && width !== undefined && height !== undefined
      ? `0 0 ${String(width)} ${String(height)}`
      : `0 0 ${String(CHART_DIMENSION_PX)} ${String(CHART_DIMENSION_PX)}`;
  if (!validSize) {
    issues.push({
      code: "INVALID_DIMENSIONS",
      severity: "error",
      message: `SVG dimensions must be ${String(CHART_DIMENSION_PX)}x${String(CHART_DIMENSION_PX)}px or ${String(FIELD_GUIDE_PORTRAIT_WIDTH_PX)}x${String(FIELD_GUIDE_PORTRAIT_HEIGHT_PX)}px (got ${String(width)}x${String(height)}).`,
    });
  }
  if (viewBox !== expectedViewBox) {
    issues.push({
      code: "INVALID_VIEWBOX",
      severity: "error",
      message: `SVG viewBox must be "${expectedViewBox}" (got "${String(viewBox)}").`,
    });
  }
  return { width, height, viewBox };
}

export function auditRenderedSvg(
  svg: string,
  options?: { readonly expectedWatermark?: string; readonly requireDisclaimer?: boolean },
): SvgAuditReport {
  const issues: ChartQaIssue[] = [];
  const { width, height, viewBox } = auditSvgDimensions(svg, issues);
  const { hasWatermark, watermarkHandle, hasDisclaimer } = auditSvgWatermarkAndDisclaimer(
    svg,
    issues,
    options,
  );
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
    watermarkHandle,
    hasDisclaimer,
    minFontSizePx,
    issues,
  };
}
