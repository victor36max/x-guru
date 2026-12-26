import {
  clamp,
  escapeXml,
  estimateTextWidthPx,
  fmt,
  normalizeWatermarkHandle,
  renderMultilineText,
  resolveDisclaimer,
  truncateLineToWidth,
  wrapText,
} from "./text-utils.js";
import { CHART_COLORS, CHART_TYPOGRAPHY, getChartTheme, type ChartThemePalette } from "./tokens.js";
import { CHART_DIMENSION_PX, type ChartSpecBase, type SlideIndicator } from "./types.js";

export const FRAME_INSET = 40;
export const CONTENT_PADDING_X = 92;
export const FOOTER_HEIGHT = 128;

export interface FrameLayout {
  readonly theme: ChartThemePalette;
  readonly contentLeft: number;
  readonly contentRight: number;
  readonly contentWidth: number;
  readonly contentTop: number;
  readonly contentBottom: number;
  readonly contentHeight: number;
  readonly watermarkText: string;
  readonly disclaimerText: string | undefined;
}

function renderTopBar(
  spec: ChartSpecBase,
  theme: ChartThemePalette,
  watermarkText: string,
  contentLeft: number,
  contentRight: number,
): string {
  const watermarkPosition = spec.watermarkPosition ?? "top-right";
  const watermarkTextLeftPad = 48;
  const watermarkTextRightPad = 32;
  const watermarkHorizontalPad = watermarkTextLeftPad + watermarkTextRightPad;
  const watermarkWidth = clamp(
    Math.ceil(
      estimateTextWidthPx(watermarkText, CHART_TYPOGRAPHY.watermarkSizePx) + watermarkHorizontalPad,
    ),
    200,
    560,
  );
  const watermarkDisplay = truncateLineToWidth(
    watermarkText,
    watermarkWidth - watermarkHorizontalPad,
    CHART_TYPOGRAPHY.watermarkSizePx,
  );
  const watermarkHandleAttr =
    watermarkDisplay === watermarkText ? "" : ` data-handle="${escapeXml(watermarkText)}"`;
  const watermarkHeight = 64;
  const watermarkY = 80;
  const watermarkX = watermarkPosition === "top-left" ? contentLeft : contentRight - watermarkWidth;
  const metaLeftX =
    watermarkPosition === "top-left" ? watermarkX + watermarkWidth + 24 : contentLeft;

  const accentBar = `<rect x="${fmt(metaLeftX)}" y="${fmt(watermarkY + 24)}" width="108" height="12" rx="6" fill="${theme.accentLine}"/>`;
  const slideBadge = renderSlideBadge(spec.slideIndicator, theme, metaLeftX + 132, watermarkY + 4);
  const watermarkPill =
    `<g data-role="watermark"${watermarkHandleAttr}>` +
    `<rect x="${fmt(watermarkX)}" y="${fmt(watermarkY)}" width="${fmt(watermarkWidth)}" height="${String(watermarkHeight)}" rx="32" fill="${theme.watermarkBg}" stroke="${theme.watermarkBorder}" stroke-width="3"/>` +
    `<circle cx="${fmt(watermarkX + 28)}" cy="${fmt(watermarkY + watermarkHeight / 2)}" r="8" fill="${CHART_COLORS.transitCobalt}"/>` +
    `<text x="${fmt(watermarkX + watermarkTextLeftPad)}" y="${fmt(watermarkY + 44)}" fill="${theme.watermarkText}" font-family="${CHART_TYPOGRAPHY.fontFamily}" font-size="${String(CHART_TYPOGRAPHY.watermarkSizePx)}" font-weight="700" text-anchor="start">${escapeXml(watermarkDisplay)}</text>` +
    `</g>`;

  return `${accentBar}${slideBadge}${watermarkPill}`;
}

function renderSlideBadge(
  slideIndicator: SlideIndicator | undefined,
  theme: ChartThemePalette,
  x: number,
  y: number,
): string {
  if (slideIndicator === undefined) {
    return "";
  }
  const current = String(slideIndicator.current).padStart(2, "0");
  const total = String(slideIndicator.total).padStart(2, "0");
  const label = `SLIDE ${current} / ${total}`;
  const pillW = Math.ceil(estimateTextWidthPx(label, 32) + 48);
  return (
    `<g data-role="slide-indicator">` +
    `<rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(pillW)}" height="54" rx="27" fill="${theme.panelBg}" stroke="${theme.border}" stroke-width="2"/>` +
    `<text x="${fmt(x + pillW / 2)}" y="${fmt(y + 38)}" fill="${theme.textPrimary}" font-family="${CHART_TYPOGRAPHY.fontFamily}" font-size="32" font-weight="700" text-anchor="middle" font-variant-numeric="tabular-nums">${escapeXml(label)}</text>` +
    `</g>`
  );
}

function renderHeaderBlock(
  spec: ChartSpecBase,
  theme: ChartThemePalette,
  contentLeft: number,
  contentRight: number,
  contentWidth: number,
): { readonly svg: string; readonly headerBottomY: number } {
  const titleLines = wrapText(spec.title, contentWidth, CHART_TYPOGRAPHY.titleSizePx, 2);
  const subtitleLines =
    spec.subtitle !== undefined && spec.subtitle.trim().length > 0
      ? wrapText(spec.subtitle, contentWidth, CHART_TYPOGRAPHY.subtitleSizePx, 2)
      : [];

  const titleBottomY = 232 + Math.max(titleLines.length - 1, 0) * 86 + 24;
  const subtitleStartY = titleBottomY + 46;
  const headerBottomY =
    subtitleLines.length > 0
      ? subtitleStartY + (subtitleLines.length - 1) * 48 + 36
      : titleBottomY + 28;

  const titleSvg = renderMultilineText({
    lines: titleLines,
    x: contentLeft,
    y: 232,
    lineHeightPx: 86,
    fontSizePx: CHART_TYPOGRAPHY.titleSizePx,
    fontWeight: 700,
    fill: theme.textPrimary,
    letterSpacing: "-0.015em",
    dataRole: "chart-title",
  });
  const subtitleSvg = renderMultilineText({
    lines: subtitleLines,
    x: contentLeft,
    y: subtitleStartY,
    lineHeightPx: 48,
    fontSizePx: CHART_TYPOGRAPHY.subtitleSizePx,
    fontWeight: 600,
    fill: theme.textSecondary,
    dataRole: "chart-subtitle",
  });
  const dividerSvg = `<line x1="${fmt(contentLeft)}" y1="${fmt(headerBottomY)}" x2="${fmt(contentRight)}" y2="${fmt(headerBottomY)}" stroke="${theme.border}" stroke-width="2"/>`;
  return { svg: `${titleSvg}${subtitleSvg}${dividerSvg}`, headerBottomY };
}

function renderFooterBlock(
  theme: ChartThemePalette,
  disclaimerText: string | undefined,
  contentLeft: number,
  contentRight: number,
  contentWidth: number,
  footerTopY: number,
): string {
  const divider = `<line x1="${fmt(contentLeft)}" y1="${fmt(footerTopY)}" x2="${fmt(contentRight)}" y2="${fmt(footerTopY)}" stroke="${theme.border}" stroke-width="2"/>`;
  let disclaimerSvg = "";
  if (disclaimerText !== undefined) {
    const lines = wrapText(
      disclaimerText,
      contentWidth - 180,
      CHART_TYPOGRAPHY.disclaimerSizePx,
      2,
    );
    const y = lines.length > 1 ? footerTopY + 52 : footerTopY + 72;
    disclaimerSvg = renderMultilineText({
      lines,
      x: contentLeft,
      y,
      lineHeightPx: 36,
      fontSizePx: CHART_TYPOGRAPHY.disclaimerSizePx,
      fontWeight: 600,
      fill: theme.textSecondary,
      dataRole: "disclaimer",
    });
  }

  const motifY = footerTopY + 62;
  const motifEndX = contentRight - 14;
  const motifSvg =
    `<g data-role="transit-motif">` +
    `<line x1="${fmt(motifEndX - 88)}" y1="${fmt(motifY)}" x2="${fmt(motifEndX)}" y2="${fmt(motifY)}" stroke="${theme.border}" stroke-width="5"/>` +
    `<circle cx="${fmt(motifEndX - 88)}" cy="${fmt(motifY)}" r="10" fill="${CHART_COLORS.transitCobalt}"/>` +
    `<circle cx="${fmt(motifEndX - 44)}" cy="${fmt(motifY)}" r="10" fill="${CHART_COLORS.signalGreen}"/>` +
    `<circle cx="${fmt(motifEndX)}" cy="${fmt(motifY)}" r="10" fill="${CHART_COLORS.signalAmber}"/>` +
    `</g>`;

  return `${divider}${disclaimerSvg}${motifSvg}`;
}

export function renderChartDocument(
  spec: ChartSpecBase,
  renderBody: (layout: FrameLayout) => string,
): string {
  const theme = getChartTheme(spec.theme ?? "midnight");
  const watermarkText = normalizeWatermarkHandle(spec.watermarkHandle);
  const disclaimerText = resolveDisclaimer(spec);
  const contentLeft = CONTENT_PADDING_X;
  const contentRight = CHART_DIMENSION_PX - CONTENT_PADDING_X;
  const contentWidth = contentRight - contentLeft;
  const footerTopY = CHART_DIMENSION_PX - FRAME_INSET - FOOTER_HEIGHT;

  const header = renderHeaderBlock(spec, theme, contentLeft, contentRight, contentWidth);
  const contentTop = header.headerBottomY + 24;
  const contentBottom = footerTopY - 24;

  const layout: FrameLayout = {
    theme,
    contentLeft,
    contentRight,
    contentWidth,
    contentTop,
    contentBottom,
    contentHeight: contentBottom - contentTop,
    watermarkText,
    disclaimerText,
  };

  const frameSize = String(CHART_DIMENSION_PX - FRAME_INSET * 2);
  const dim = String(CHART_DIMENSION_PX);
  const bg =
    `<rect x="0" y="0" width="${dim}" height="${dim}" fill="${theme.canvasBg}"/>` +
    `<rect x="${String(FRAME_INSET)}" y="${String(FRAME_INSET)}" width="${frameSize}" height="${frameSize}" rx="24" fill="${theme.frameBg}" stroke="${theme.border}" stroke-width="3"/>`;
  const topBar = renderTopBar(spec, theme, watermarkText, contentLeft, contentRight);
  const body = renderBody(layout);
  const footer = renderFooterBlock(
    theme,
    disclaimerText,
    contentLeft,
    contentRight,
    contentWidth,
    footerTopY,
  );

  const ariaLabel = escapeXml(`${spec.title} (${watermarkText})`);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${dim}" height="${dim}" viewBox="0 0 ${dim} ${dim}" role="img" aria-label="${ariaLabel}" data-chart-kind="${spec.kind}">${bg}${topBar}${header.svg}${body}${footer}</svg>`;
}
