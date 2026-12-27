import {
  escapeXml,
  estimateTextWidthPx,
  fmt,
  normalizeWatermarkHandle,
  resolveDisclaimer,
  truncateLineToWidth,
} from "../text-utils.js";
import { CHART_TYPOGRAPHY, EDITORIAL_PAPER_COLORS as P } from "../tokens.js";
import { getChartDimensions, type FieldGuideSlideChartSpec } from "../types.js";
import { renderFieldGuideCoverBody, type FieldGuideFrameMetrics } from "./field-guide-cover.js";
import { renderFieldGuideRuleBody } from "./field-guide-rule.js";

function renderEditorialTopBar(spec: FieldGuideSlideChartSpec, m: FieldGuideFrameMetrics): string {
  const eyebrowText =
    spec.eyebrow.trim().length > 0 ? spec.eyebrow.trim().toUpperCase() : "FIELD GUIDE";
  const rightMeta =
    spec.variant === "cover"
      ? (spec.editionTag?.trim().toUpperCase() ?? `${String(spec.totalSlides)} SLIDES`)
      : `${String(spec.slideNumber)} OF ${String(spec.totalSlides)}`;
  const leftDisplay = truncateLineToWidth(eyebrowText, Math.floor(m.contentWidth * 0.65), 28);
  const rightDisplay = truncateLineToWidth(rightMeta, Math.floor(m.contentWidth * 0.32), 28);

  return (
    `<g data-role="fg-top-bar">` +
    `<rect x="${fmt(m.contentLeft)}" y="96" width="14" height="14" rx="2" fill="${P.vermilionAccent}"/>` +
    `<text x="${fmt(m.contentLeft + 28)}" y="114" fill="${P.inkPrimary}" font-family="${CHART_TYPOGRAPHY.fontFamily}" font-size="28" font-weight="700" letter-spacing="0.1em">${escapeXml(leftDisplay)}</text>` +
    `<text x="${fmt(m.contentRight)}" y="114" fill="${P.inkSecondary}" font-family="${CHART_TYPOGRAPHY.fontFamily}" font-size="28" font-weight="700" text-anchor="end" letter-spacing="0.08em" font-variant-numeric="tabular-nums" data-role="fg-slide-counter">${escapeXml(rightDisplay)}</text>` +
    `<line x1="${fmt(m.contentLeft)}" y1="146" x2="${fmt(m.contentRight)}" y2="146" stroke="${P.ruleStrong}" stroke-width="2.5"/>` +
    `</g>`
  );
}

function renderFooterDisclaimer(
  disclaimerText: string | undefined,
  wmDisplay: string,
  slideLabel: string,
  m: FieldGuideFrameMetrics,
): string {
  if (disclaimerText === undefined) return "";
  const wmRightX = m.contentLeft + 28 + Math.ceil(estimateTextWidthPx(wmDisplay, 32));
  const slideNumW = Math.max(48, Math.ceil(estimateTextWidthPx(slideLabel, 34)));
  const gapLeft = wmRightX + 36;
  const gapRight = m.contentRight - slideNumW - 36;
  const gapWidth = gapRight - gapLeft;
  if (gapWidth < 120) return "";

  const centerX = m.width / 2;
  const symmetricMaxW = Math.max(0, 2 * Math.min(centerX - gapLeft, gapRight - centerX));
  const fullWidth = estimateTextWidthPx(disclaimerText, 26);
  const useSlideCenter = fullWidth <= symmetricMaxW;
  const disclaimerX = useSlideCenter ? centerX : (gapLeft + gapRight) / 2;
  const display = useSlideCenter
    ? disclaimerText
    : truncateLineToWidth(disclaimerText, gapWidth, 26);

  return `<text x="${fmt(disclaimerX)}" y="1914" fill="${P.inkSecondary}" font-family="${CHART_TYPOGRAPHY.fontFamily}" font-size="26" font-weight="600" text-anchor="middle" data-role="disclaimer">${escapeXml(display)}</text>`;
}

function renderEditorialFooter(
  spec: FieldGuideSlideChartSpec,
  watermarkText: string,
  disclaimerText: string | undefined,
  m: FieldGuideFrameMetrics,
): string {
  const wmMaxW = 420;
  const wmDisplay = truncateLineToWidth(watermarkText, wmMaxW, 32);
  const wmHandleAttr =
    wmDisplay === watermarkText ? "" : ` data-handle="${escapeXml(watermarkText)}"`;
  const slideLabel = String(spec.slideNumber);
  const disclaimerSvg = renderFooterDisclaimer(disclaimerText, wmDisplay, slideLabel, m);

  return (
    `<g data-role="fg-footer">` +
    `<line x1="${fmt(m.contentLeft)}" y1="1852" x2="${fmt(m.contentRight)}" y2="1852" stroke="${P.ruleStrong}" stroke-width="2.5"/>` +
    `<g data-role="watermark"${wmHandleAttr}>` +
    `<circle cx="${fmt(m.contentLeft + 9)}" cy="1904" r="7" fill="${P.vermilionAccent}"/>` +
    `<text x="${fmt(m.contentLeft + 28)}" y="1916" fill="${P.inkPrimary}" font-family="${CHART_TYPOGRAPHY.fontFamily}" font-size="32" font-weight="700" text-anchor="start">${escapeXml(wmDisplay)}</text>` +
    `</g>` +
    disclaimerSvg +
    `<text x="${fmt(m.contentRight)}" y="1918" fill="${P.inkPrimary}" font-family="${CHART_TYPOGRAPHY.fontFamily}" font-size="34" font-weight="700" text-anchor="end" font-variant-numeric="tabular-nums" data-role="slide-number">${escapeXml(slideLabel)}</text>` +
    `</g>`
  );
}

export function renderFieldGuideSlideSvg(spec: FieldGuideSlideChartSpec): string {
  const { width, height } = getChartDimensions(spec);
  const isPortrait = width < height;
  const padX = isPortrait ? 84 : 108;
  const metrics: FieldGuideFrameMetrics = {
    width,
    height,
    contentLeft: padX,
    contentRight: width - padX,
    contentWidth: width - padX * 2,
    isPortrait,
  };

  const watermarkText = normalizeWatermarkHandle(spec.watermarkHandle);
  const disclaimerText = resolveDisclaimer(spec);
  const bg =
    `<rect x="0" y="0" width="${String(width)}" height="${String(height)}" fill="${P.paperBg}"/>` +
    `<rect x="28" y="28" width="${String(width - 56)}" height="${String(height - 56)}" rx="18" fill="none" stroke="${P.hairline}" stroke-width="2"/>`;

  const topBar = renderEditorialTopBar(spec, metrics);
  const body =
    spec.variant === "cover"
      ? renderFieldGuideCoverBody(spec, metrics)
      : renderFieldGuideRuleBody(spec, metrics);
  const footer = renderEditorialFooter(spec, watermarkText, disclaimerText, metrics);
  const ariaLabel = escapeXml(`${spec.title} (${watermarkText})`);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${String(width)}" height="${String(height)}" viewBox="0 0 ${String(width)} ${String(height)}" role="img" aria-label="${ariaLabel}" data-chart-kind="field_guide_slide" data-variant="${spec.variant}">${bg}${topBar}${body}${footer}</svg>`;
}
