import {
  escapeXml,
  estimateTextWidthPx,
  fmt,
  renderMultilineText,
  truncateLineToWidth,
  wrapText,
} from "../text-utils.js";
import { CHART_TYPOGRAPHY, EDITORIAL_PAPER_COLORS as P } from "../tokens.js";
import type { FieldGuideDataRow, FieldGuideFixStep, FieldGuideSlideChartSpec } from "../types.js";
import type { FieldGuideFrameMetrics } from "./field-guide-cover.js";
import { renderFieldGuideVisualBlock } from "./field-guide-visuals.js";

function renderProblemQuote(quoteRaw: string | undefined, m: FieldGuideFrameMetrics): string {
  const quoteText = quoteRaw?.trim() ?? "";
  const quoteLines = quoteText.length > 0 ? wrapText(quoteText, m.contentWidth - 34, 32, 2) : [];
  if (quoteLines.length === 0) return "";
  const quoteTopY = 382;
  return (
    `<rect x="${fmt(m.contentLeft)}" y="${String(quoteTopY - 24)}" width="6" height="${String(quoteLines.length * 42 + 10)}" rx="3" fill="${P.vermilionAccent}"/>` +
    renderMultilineText({
      lines: quoteLines,
      x: m.contentLeft + 24,
      y: quoteTopY + 8,
      lineHeightPx: 42,
      fontSizePx: 32,
      fontWeight: 600,
      fontStyle: "italic",
      fill: P.inkSecondary,
      dataRole: "fg-problem-quote",
    })
  );
}

function renderRuleHeader(spec: FieldGuideSlideChartSpec, m: FieldGuideFrameMetrics): string {
  const rawNum =
    spec.ruleNumber !== undefined && spec.ruleNumber.trim().length > 0
      ? spec.ruleNumber.trim()
      : String(spec.slideNumber).padStart(2, "0");
  const numDisplay = truncateLineToWidth(rawNum, 220, 138);
  const headlineX =
    m.contentLeft + Math.max(150, Math.ceil(estimateTextWidthPx(numDisplay, 138))) + 28;
  const headlineW = Math.max(400, m.contentRight - headlineX);
  const titleSize = m.isPortrait ? 52 : 58;
  const titleLineH = m.isPortrait ? 62 : 68;
  const titleLines = wrapText(spec.title, headlineW, titleSize, 2);
  const accentText = spec.accentPhrase?.trim() ?? "";
  const accentSize = m.isPortrait ? 38 : 42;
  const accentLines = accentText.length > 0 ? wrapText(accentText, headlineW, accentSize, 1) : [];

  return (
    `<g data-role="fg-rule-header">` +
    `<text x="${fmt(m.contentLeft)}" y="314" fill="${P.vermilionAccent}" font-family="${CHART_TYPOGRAPHY.fontFamily}" font-size="138" font-weight="700" font-variant-numeric="tabular-nums" data-role="fg-rule-number">${escapeXml(numDisplay)}</text>` +
    renderMultilineText({
      lines: titleLines,
      x: headlineX,
      y: 238,
      lineHeightPx: titleLineH,
      fontSizePx: titleSize,
      fontWeight: 700,
      fill: P.inkPrimary,
      letterSpacing: "-0.015em",
      dataRole: "chart-title",
    }) +
    renderMultilineText({
      lines: accentLines,
      x: headlineX,
      y: 238 + Math.max(titleLines.length - 1, 0) * titleLineH + 54,
      lineHeightPx: 48,
      fontSizePx: accentSize,
      fontWeight: 700,
      fontStyle: "italic",
      fill: P.vermilionAccent,
      dataRole: "fg-accent-phrase",
    }) +
    renderProblemQuote(spec.problemQuote, m) +
    `</g>`
  );
}

function renderMistakeColumn(
  headingText: string,
  bodyText: string,
  x: number,
  width: number,
  topY: number,
): string {
  const cleanHeading =
    headingText.trim().length > 0 ? headingText.trim().toUpperCase() : "THE MISTAKE";
  const bodyLines = wrapText(bodyText, width, 34, 7);
  return (
    `<g data-role="fg-rule-mistake">` +
    `<text x="${fmt(x)}" y="${fmt(topY + 26)}" fill="${P.vermilionInk}" font-family="${CHART_TYPOGRAPHY.fontFamily}" font-size="28" font-weight="700" letter-spacing="0.08em">${escapeXml(cleanHeading)}</text>` +
    renderMultilineText({
      lines: bodyLines,
      x,
      y: topY + 84,
      lineHeightPx: 48,
      fontSizePx: 34,
      fontWeight: 400,
      fill: P.inkPrimary,
    }) +
    `</g>`
  );
}

function renderProofNoteBox(
  proofNote: string | undefined,
  x: number,
  y: number,
  width: number,
): string {
  const proofText = proofNote?.trim() ?? "";
  if (proofText.length === 0) return "";
  const proofLines = wrapText(proofText, width - 40, 28, 2);
  const proofH = proofLines.length > 1 ? 94 : 62;
  return (
    `<g data-role="fg-proof-note">` +
    `<rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(width)}" height="${String(proofH)}" rx="10" fill="${P.paperRecessed}"/>` +
    `<rect x="${fmt(x)}" y="${fmt(y)}" width="6" height="${String(proofH)}" rx="3" fill="${P.inkPrimary}"/>` +
    renderMultilineText({
      lines: proofLines,
      x: x + 22,
      y: y + 38,
      lineHeightPx: 36,
      fontSizePx: 28,
      fontWeight: 600,
      fill: P.inkPrimary,
    }) +
    `</g>`
  );
}

function renderDataColumn(params: {
  readonly headingText: string;
  readonly rows: readonly FieldGuideDataRow[];
  readonly proofNote: string | undefined;
  readonly x: number;
  readonly width: number;
  readonly topY: number;
}): string {
  const cleanHeading =
    params.headingText.trim().length > 0 ? params.headingText.trim().toUpperCase() : "THE DATA";
  const visible = params.rows.slice(0, 4);
  const rowH = 68;
  const tableTopY = params.topY + 46;
  const valueMaxW = Math.floor(params.width * 0.42);
  const labelMaxW = params.width - valueMaxW - 28;

  const rowsSvg = visible
    .map((row, idx) => {
      const y = tableTopY + idx * rowH;
      const hi = row.highlight === true;
      const rowBg = hi
        ? `<rect x="${fmt(params.x)}" y="${fmt(y)}" width="${fmt(params.width)}" height="${String(rowH)}" rx="8" fill="${P.paperRecessed}"/>`
        : "";
      const divider = `<line x1="${fmt(params.x)}" y1="${fmt(y + rowH)}" x2="${fmt(params.x + params.width)}" y2="${fmt(y + rowH)}" stroke="${P.hairlineSoft}" stroke-width="2"/>`;
      return (
        `<g data-role="fg-data-row">${rowBg}` +
        `<text x="${fmt(params.x + 12)}" y="${fmt(y + 45)}" fill="${P.inkSecondary}" font-family="${CHART_TYPOGRAPHY.fontFamily}" font-size="32" font-weight="600">${escapeXml(truncateLineToWidth(row.label, labelMaxW, 32))}</text>` +
        `<text x="${fmt(params.x + params.width - 12)}" y="${fmt(y + 45)}" fill="${hi ? P.vermilionInk : P.inkPrimary}" font-family="${CHART_TYPOGRAPHY.fontFamily}" font-size="32" font-weight="700" text-anchor="end" font-variant-numeric="tabular-nums">${escapeXml(truncateLineToWidth(row.value, valueMaxW, 32))}</text>` +
        `${divider}</g>`
      );
    })
    .join("");

  const proofY = tableTopY + Math.max(visible.length, 1) * rowH + 22;
  return (
    `<g data-role="fg-rule-data">` +
    `<text x="${fmt(params.x)}" y="${fmt(params.topY + 26)}" fill="${P.inkPrimary}" font-family="${CHART_TYPOGRAPHY.fontFamily}" font-size="28" font-weight="700" letter-spacing="0.08em">${escapeXml(cleanHeading)}</text>` +
    rowsSvg +
    renderProofNoteBox(params.proofNote, params.x, proofY, params.width) +
    `</g>`
  );
}

function renderFixStepCard(step: FieldGuideFixStep, idx: number, x: number, colW: number): string {
  const cardTopY = 1522;
  const titleLines = wrapText(step.title, colW - 44, 32, 2);
  const detailLines = wrapText(step.detail, colW - 44, 28, 3);
  return (
    `<g data-role="fg-fix-step">` +
    `<rect x="${fmt(x)}" y="${String(cardTopY)}" width="${fmt(colW)}" height="294" rx="12" fill="${P.paperCard}" stroke="${P.hairline}" stroke-width="2"/>` +
    `<circle cx="${fmt(x + 42)}" cy="${String(cardTopY + 42)}" r="22" fill="${P.inkPrimary}"/>` +
    `<text x="${fmt(x + 42)}" y="${String(cardTopY + 53)}" fill="${P.vermilionTextOnFill}" font-family="${CHART_TYPOGRAPHY.fontFamily}" font-size="30" font-weight="700" text-anchor="middle" font-variant-numeric="tabular-nums">${String(idx + 1)}</text>` +
    renderMultilineText({
      lines: titleLines,
      x: x + 22,
      y: cardTopY + 104,
      lineHeightPx: 40,
      fontSizePx: 32,
      fontWeight: 700,
      fill: P.inkPrimary,
    }) +
    renderMultilineText({
      lines: detailLines,
      x: x + 22,
      y: cardTopY + 104 + Math.max(titleLines.length, 1) * 40 + 10,
      lineHeightPx: 36,
      fontSizePx: 28,
      fontWeight: 400,
      fill: P.inkSecondary,
    }) +
    `</g>`
  );
}

function renderFixSection(
  fixLabel: string,
  fixThesis: string,
  steps: readonly FieldGuideFixStep[],
  m: FieldGuideFrameMetrics,
): string {
  const labelText = fixLabel.trim().length > 0 ? fixLabel.trim().toUpperCase() : "THE FIX";
  const pillW = Math.max(150, Math.ceil(estimateTextWidthPx(labelText, 28) + 48));
  const thesisX = m.contentLeft + pillW + 26;
  const thesisLines = wrapText(fixThesis, Math.max(360, m.contentRight - thesisX), 38, 2);
  const visibleSteps = steps.slice(0, 3);
  const colGap = 28;
  const colW =
    (m.contentWidth - colGap * (Math.max(visibleSteps.length, 1) - 1)) /
    Math.max(visibleSteps.length, 1);
  const stepCards = visibleSteps
    .map((step, idx) => renderFixStepCard(step, idx, m.contentLeft + idx * (colW + colGap), colW))
    .join("");

  return (
    `<g data-role="fg-fix-section">` +
    `<line x1="${fmt(m.contentLeft)}" y1="1384" x2="${fmt(m.contentRight)}" y2="1384" stroke="${P.ruleStrong}" stroke-width="3"/>` +
    `<rect x="${fmt(m.contentLeft)}" y="1410" width="${fmt(pillW)}" height="48" rx="8" fill="${P.vermilionAccent}"/>` +
    `<text x="${fmt(m.contentLeft + pillW / 2)}" y="1444" fill="${P.vermilionTextOnFill}" font-family="${CHART_TYPOGRAPHY.fontFamily}" font-size="28" font-weight="700" text-anchor="middle" letter-spacing="0.08em">${escapeXml(labelText)}</text>` +
    renderMultilineText({
      lines: thesisLines,
      x: thesisX,
      y: thesisLines.length > 1 ? 1436 : 1448,
      lineHeightPx: 46,
      fontSizePx: 38,
      fontWeight: 700,
      fill: P.inkPrimary,
      dataRole: "fg-fix-thesis",
    }) +
    stepCards +
    `</g>`
  );
}

export function renderFieldGuideRuleBody(
  spec: FieldGuideSlideChartSpec,
  m: FieldGuideFrameMetrics,
): string {
  const visualSvg = renderFieldGuideVisualBlock(spec.visual, {
    x: m.contentLeft,
    y: 478,
    width: m.contentWidth,
    height: 374,
  });

  const bodyTopY = 892;
  const gutter = 64;
  const leftW = Math.floor((m.contentWidth - gutter) * 0.46);
  const rightW = m.contentWidth - gutter - leftW;
  const rightX = m.contentLeft + leftW + gutter;
  const dividerX = m.contentLeft + leftW + gutter / 2;

  const bodyDivider =
    `<line x1="${fmt(m.contentLeft)}" y1="876" x2="${fmt(m.contentRight)}" y2="876" stroke="${P.hairline}" stroke-width="2"/>` +
    `<line x1="${fmt(dividerX)}" y1="${String(bodyTopY + 4)}" x2="${fmt(dividerX)}" y2="1358" stroke="${P.hairline}" stroke-width="2.5"/>`;

  return (
    renderRuleHeader(spec, m) +
    visualSvg +
    bodyDivider +
    renderMistakeColumn(
      spec.mistakeHeading ?? "The mistake",
      spec.mistakeBody ?? "",
      m.contentLeft,
      leftW,
      bodyTopY,
    ) +
    renderDataColumn({
      headingText: spec.dataHeading ?? "The data",
      rows: spec.dataRows ?? [],
      proofNote: spec.proofNote,
      x: rightX,
      width: rightW,
      topY: bodyTopY,
    }) +
    renderFixSection(spec.fixLabel ?? "THE FIX", spec.fixThesis ?? "", spec.fixSteps ?? [], m)
  );
}
