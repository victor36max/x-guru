import { estimateTextWidthPx, truncateLineToWidth, wrapText } from "../text-utils.js";
import type { FieldGuideSlideChartSpec } from "../types.js";

export interface FieldGuideFrameMetrics {
  readonly width: number;
  readonly height: number;
  readonly contentLeft: number;
  readonly contentRight: number;
  readonly contentWidth: number;
  readonly isPortrait: boolean;
}

function measureCoverHeroLines(
  spec: FieldGuideSlideChartSpec,
  m: FieldGuideFrameMetrics,
  compact: boolean,
) {
  const titleSize = compact ? (m.isPortrait ? 60 : 68) : m.isPortrait ? 70 : 80;
  const titleLineH = compact ? (m.isPortrait ? 70 : 78) : m.isPortrait ? 82 : 92;
  const accentSize = compact ? (m.isPortrait ? 44 : 50) : m.isPortrait ? 54 : 62;
  const accentLineH = compact ? (m.isPortrait ? 54 : 60) : m.isPortrait ? 64 : 74;
  const subSize = compact ? 32 : 34;
  const subLineH = compact ? 42 : 44;
  const titleLines = wrapText(spec.title, m.contentWidth - 40, titleSize, 3);
  const accentText = spec.accentPhrase?.trim() ?? "";
  const accentLines =
    accentText.length > 0 ? wrapText(accentText, m.contentWidth - 60, accentSize, 2) : [];
  const subText = spec.subtitle?.trim() ?? "";
  const subLines = subText.length > 0 ? wrapText(subText, m.contentWidth - 120, subSize, 2) : [];
  return {
    titleSize,
    titleLineH,
    titleLines,
    accentSize,
    accentLineH,
    accentLines,
    subSize,
    subLineH,
    subLines,
  };
}

export function computeCoverHeroLayout(spec: FieldGuideSlideChartSpec, m: FieldGuideFrameMetrics) {
  const initial = measureCoverHeroLines(spec, m, false);
  const isCrowded =
    initial.titleLines.length >= 3 ||
    initial.titleLines.length + initial.accentLines.length + initial.subLines.length >= 5;
  const sized = isCrowded ? measureCoverHeroLines(spec, m, true) : initial;

  const titleStartY = isCrowded ? 228 : 248;
  const titleLastY = titleStartY + Math.max(sized.titleLines.length - 1, 0) * sized.titleLineH;
  const titleBottomY = titleLastY + Math.ceil(sized.titleSize * 0.25);

  const hasAccent = sized.accentLines.length > 0;
  const accentStartY = hasAccent
    ? titleBottomY + 18 + Math.ceil(sized.accentSize * 0.78)
    : titleLastY;
  const accentLastY = hasAccent
    ? accentStartY + Math.max(sized.accentLines.length - 1, 0) * sized.accentLineH
    : titleLastY;
  const accentBottomY = hasAccent ? accentLastY + Math.ceil(sized.accentSize * 0.25) : titleBottomY;

  const hasSub = sized.subLines.length > 0;
  const subStartY = hasSub ? accentBottomY + 20 + Math.ceil(sized.subSize * 0.78) : accentBottomY;
  const subLastY = hasSub
    ? subStartY + Math.max(sized.subLines.length - 1, 0) * sized.subLineH
    : accentBottomY;
  const subBottomY = hasSub ? subLastY + Math.ceil(sized.subSize * 0.25) : accentBottomY;

  const ruleY = subBottomY + 28;
  const cardY = Math.max(592, ruleY + 6 + 34);
  return { ...sized, titleStartY, accentStartY, subStartY, ruleY, cardY };
}

function measureRuleHeadline(spec: FieldGuideSlideChartSpec, m: FieldGuideFrameMetrics) {
  const rawNum =
    spec.ruleNumber !== undefined && spec.ruleNumber.trim().length > 0
      ? spec.ruleNumber.trim()
      : String(spec.slideNumber).padStart(2, "0");
  const numDisplay = truncateLineToWidth(rawNum, 220, 138);
  const headlineX =
    m.contentLeft + Math.max(150, Math.ceil(estimateTextWidthPx(numDisplay, 138))) + 28;
  const headlineW = Math.max(400, m.contentRight - headlineX);
  const titleSize = m.isPortrait ? 52 : 58;
  const titleLineH = m.isPortrait ? 60 : 66;
  const titleStartY = 224;
  const titleLines = wrapText(spec.title, headlineW, titleSize, 2);
  const accentText = spec.accentPhrase?.trim() ?? "";
  const accentSize = m.isPortrait ? 38 : 42;
  const accentLines = accentText.length > 0 ? wrapText(accentText, headlineW, accentSize, 1) : [];
  return {
    numDisplay,
    headlineX,
    titleSize,
    titleLineH,
    titleStartY,
    titleLines,
    accentSize,
    accentLines,
  };
}

export function computeRuleHeaderLayout(spec: FieldGuideSlideChartSpec, m: FieldGuideFrameMetrics) {
  const head = measureRuleHeadline(spec, m);
  const ruleNumBaselineY = 304;
  const titleLastY = head.titleStartY + Math.max(head.titleLines.length - 1, 0) * head.titleLineH;
  const titleBottomY = titleLastY + Math.ceil(head.titleSize * 0.25);

  const hasAccent = head.accentLines.length > 0;
  const accentStartY = hasAccent
    ? titleBottomY + 14 + Math.ceil(head.accentSize * 0.78)
    : titleLastY;
  const accentBottomY = hasAccent ? accentStartY + Math.ceil(head.accentSize * 0.25) : titleBottomY;

  const headerBottomY = Math.max(ruleNumBaselineY + 12, accentBottomY);
  const quoteText = spec.problemQuote?.trim() ?? "";
  const quoteLines = quoteText.length > 0 ? wrapText(quoteText, m.contentWidth - 34, 32, 2) : [];
  const quoteBarTopY = headerBottomY + 20;
  const quoteBarHeight = quoteLines.length > 0 ? quoteLines.length * 42 + 12 : 0;
  const quoteFirstBaselineY = quoteBarTopY + 34;
  const quoteBottomY = quoteLines.length > 0 ? quoteBarTopY + quoteBarHeight : headerBottomY;
  const visualY = Math.max(430, quoteBottomY + 22);

  return {
    ...head,
    ruleNumBaselineY,
    accentStartY,
    quoteLines,
    quoteBarTopY,
    quoteBarHeight,
    quoteFirstBaselineY,
    visualY,
  };
}

export function computeComparisonSideLayout(p: {
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly label: string;
  readonly value: string;
  readonly sub: string | undefined;
}) {
  const labelDisplay = truncateLineToWidth(p.label.toUpperCase(), p.width - 48, 26);
  const singleVal = wrapText(p.value, p.width - 48, 56, 2);
  const compactVal = singleVal.length > 1;
  const valFontSize = compactVal ? 44 : 56;
  const valLineH = compactVal ? 50 : 62;
  const valLines = compactVal ? wrapText(p.value, p.width - 48, valFontSize, 2) : singleVal;
  const subLines =
    p.sub !== undefined && p.sub.trim().length > 0 ? wrapText(p.sub, p.width - 48, 28, 2) : [];

  const labelY = p.y + 44;
  const subFontSize = 28;
  const subLineH = 34;
  const subStartY = subLines.length > 1 ? p.y + p.height - 24 - subLineH : p.y + p.height - 32;
  const valRegionTop = labelY + 14;
  const valRegionBottom =
    subLines.length > 0 ? subStartY - Math.ceil(subFontSize * 0.75) - 16 : p.y + p.height - 20;
  const valSpanH =
    Math.ceil(valFontSize * 0.75) +
    Math.max(valLines.length - 1, 0) * valLineH +
    Math.ceil(valFontSize * 0.25);
  const valTopY = valRegionTop + Math.max(0, (valRegionBottom - valRegionTop - valSpanH) / 2);
  const valStartY = Math.round(valTopY + Math.ceil(valFontSize * 0.75));
  return {
    labelDisplay,
    labelY,
    valLines,
    valFontSize,
    valLineH,
    valStartY,
    subLines,
    subFontSize,
    subLineH,
    subStartY,
  };
}
