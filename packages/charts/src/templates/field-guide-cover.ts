import {
  escapeXml,
  fmt,
  renderMultilineText,
  truncateLineToWidth,
  wrapText,
} from "../text-utils.js";
import { CHART_TYPOGRAPHY, EDITORIAL_PAPER_COLORS as P } from "../tokens.js";
import type {
  FieldGuidePipelineStep,
  FieldGuideSlideChartSpec,
  FieldGuideTocItem,
} from "../types.js";

export interface FieldGuideFrameMetrics {
  readonly width: number;
  readonly height: number;
  readonly contentLeft: number;
  readonly contentRight: number;
  readonly contentWidth: number;
  readonly isPortrait: boolean;
}

function computeCoverHeroLayout(spec: FieldGuideSlideChartSpec, m: FieldGuideFrameMetrics) {
  const titleSize = m.isPortrait ? 72 : 82;
  const titleLineH = m.isPortrait ? 86 : 96;
  const titleLines = wrapText(spec.title, m.contentWidth - 40, titleSize, 3);
  const titleBottomY = 248 + Math.max(titleLines.length - 1, 0) * titleLineH;
  const accentText = spec.accentPhrase?.trim() ?? "";
  const accentSize = m.isPortrait ? 56 : 64;
  const accentLineH = m.isPortrait ? 68 : 76;
  const accentLines =
    accentText.length > 0 ? wrapText(accentText, m.contentWidth - 60, accentSize, 2) : [];
  const accentStartY = titleBottomY + (accentLines.length > 0 ? 78 : 0);
  const accentBottomY =
    accentLines.length > 0
      ? accentStartY + Math.max(accentLines.length - 1, 0) * accentLineH
      : titleBottomY;
  const subText = spec.subtitle?.trim() ?? "";
  const subLines = subText.length > 0 ? wrapText(subText, m.contentWidth - 120, 34, 2) : [];
  const subStartY = accentBottomY + 56;
  const ruleY = Math.min(
    592,
    subLines.length > 0 ? subStartY + (subLines.length - 1) * 44 + 34 : accentBottomY + 42,
  );
  return {
    titleSize,
    titleLineH,
    titleLines,
    accentSize,
    accentLineH,
    accentLines,
    accentStartY,
    subLines,
    subStartY,
    ruleY,
  };
}

function renderCoverHero(spec: FieldGuideSlideChartSpec, m: FieldGuideFrameMetrics): string {
  const cx = m.width / 2;
  const h = computeCoverHeroLayout(spec, m);
  return (
    `<g data-role="fg-cover-hero">` +
    renderMultilineText({
      lines: h.titleLines,
      x: cx,
      y: 248,
      lineHeightPx: h.titleLineH,
      fontSizePx: h.titleSize,
      fontWeight: 700,
      fill: P.inkPrimary,
      anchor: "middle",
      letterSpacing: "-0.02em",
      dataRole: "chart-title",
    }) +
    renderMultilineText({
      lines: h.accentLines,
      x: cx,
      y: h.accentStartY,
      lineHeightPx: h.accentLineH,
      fontSizePx: h.accentSize,
      fontWeight: 700,
      fontStyle: "italic",
      fill: P.vermilionAccent,
      anchor: "middle",
      dataRole: "fg-accent-phrase",
    }) +
    renderMultilineText({
      lines: h.subLines,
      x: cx,
      y: h.subStartY,
      lineHeightPx: 44,
      fontSizePx: 34,
      fontWeight: 600,
      fill: P.inkSecondary,
      anchor: "middle",
      dataRole: "chart-subtitle",
    }) +
    `<rect x="${fmt(cx - 54)}" y="${fmt(h.ruleY)}" width="108" height="6" rx="3" fill="${P.vermilionAccent}"/>` +
    `</g>`
  );
}

function renderPipelineStepBox(
  step: FieldGuidePipelineStep,
  idx: number,
  x: number,
  boxY: number,
  stepW: number,
  boxH: number,
): string {
  const hi = step.highlight === true;
  const labelLines = wrapText(step.label, stepW - 34, 32, 2);
  const detailText = step.detail?.trim() ?? "";
  const detailLines = detailText.length > 0 ? wrapText(detailText, stepW - 34, 26, 2) : [];
  return (
    `<g data-role="fg-pipeline-step">` +
    `<rect x="${fmt(x)}" y="${fmt(boxY)}" width="${fmt(stepW)}" height="${fmt(boxH)}" rx="12" fill="${hi ? P.paperBg : P.paperRecessed}" stroke="${hi ? P.vermilionAccent : P.hairline}" stroke-width="${hi ? "3" : "2"}"/>` +
    `<rect x="${fmt(x + 18)}" y="${fmt(boxY + 18)}" width="54" height="36" rx="8" fill="${hi ? P.vermilionAccent : P.inkPrimary}"/>` +
    `<text x="${fmt(x + 45)}" y="${fmt(boxY + 45)}" fill="${P.vermilionTextOnFill}" font-family="${CHART_TYPOGRAPHY.fontFamily}" font-size="26" font-weight="700" text-anchor="middle" font-variant-numeric="tabular-nums">${String(idx + 1).padStart(2, "0")}</text>` +
    renderMultilineText({
      lines: labelLines,
      x: x + 18,
      y: boxY + 96,
      lineHeightPx: 40,
      fontSizePx: 32,
      fontWeight: 700,
      fill: P.inkPrimary,
    }) +
    renderMultilineText({
      lines: detailLines,
      x: x + 18,
      y: boxY + 96 + Math.max(labelLines.length, 1) * 40 + 10,
      lineHeightPx: 34,
      fontSizePx: 26,
      fontWeight: 600,
      fill: P.inkSecondary,
    }) +
    `</g>`
  );
}

function renderCoverPipeline(
  steps: readonly FieldGuidePipelineStep[],
  m: FieldGuideFrameMetrics,
): string {
  const visible = steps.slice(0, 4);
  const cardY = 636;
  const cardH = 340;
  const card =
    `<rect x="${fmt(m.contentLeft)}" y="${fmt(cardY)}" width="${fmt(m.contentWidth)}" height="${String(cardH)}" rx="16" fill="${P.paperCard}" stroke="${P.hairline}" stroke-width="2.5"/>` +
    `<text x="${fmt(m.contentLeft + 36)}" y="${fmt(cardY + 48)}" fill="${P.inkSecondary}" font-family="${CHART_TYPOGRAPHY.fontFamily}" font-size="26" font-weight="700" letter-spacing="0.1em">THE PIPELINE</text>`;
  if (visible.length === 0) return `<g data-role="fg-cover-pipeline">${card}</g>`;

  const innerPad = 36;
  const arrowGap = 44;
  const boxY = cardY + 74;
  const boxH = cardH - 106;
  const stepW =
    (m.contentWidth - innerPad * 2 - arrowGap * Math.max(visible.length - 1, 0)) / visible.length;
  const midY = boxY + boxH / 2;

  const boxes = visible
    .map((step, idx) => {
      const x = m.contentLeft + innerPad + idx * (stepW + arrowGap);
      const arrow =
        idx < visible.length - 1
          ? `<line x1="${fmt(x + stepW + 6)}" y1="${fmt(midY)}" x2="${fmt(x + stepW + arrowGap - 10)}" y2="${fmt(midY)}" stroke="${P.inkPrimary}" stroke-width="3"/>` +
            `<path d="M ${fmt(x + stepW + arrowGap - 20)} ${fmt(midY - 9)} L ${fmt(x + stepW + arrowGap - 6)} ${fmt(midY)} L ${fmt(x + stepW + arrowGap - 20)} ${fmt(midY + 9)}" fill="none" stroke="${P.inkPrimary}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`
          : "";
      return `${renderPipelineStepBox(step, idx, x, boxY, stepW, boxH)}${arrow}`;
    })
    .join("");
  return `<g data-role="fg-cover-pipeline">${card}${boxes}</g>`;
}

function renderSummaryColumn(
  paragraphs: readonly string[],
  x: number,
  width: number,
  topY: number,
  bottomY: number,
): string {
  const heading = `<text x="${fmt(x)}" y="${fmt(topY + 28)}" fill="${P.vermilionInk}" font-family="${CHART_TYPOGRAPHY.fontFamily}" font-size="28" font-weight="700" letter-spacing="0.1em">FIELD NOTES</text>`;
  let cursorY = topY + 92;
  const blocks: string[] = [];
  for (const para of paragraphs.slice(0, 4)) {
    const trimmed = para.trim();
    if (trimmed.length === 0 || cursorY > bottomY - 40) {
      continue;
    }
    const maxLines = Math.max(1, Math.min(5, Math.floor((bottomY - cursorY) / 48)));
    const lines = wrapText(trimmed, width, 34, maxLines);
    blocks.push(
      renderMultilineText({
        lines,
        x,
        y: cursorY,
        lineHeightPx: 48,
        fontSizePx: 34,
        fontWeight: 400,
        fill: P.inkPrimary,
      }),
    );
    cursorY += lines.length * 48 + 36;
  }
  return `<g data-role="fg-cover-summary">${heading}${blocks.join("")}</g>`;
}

function renderTocColumn(
  headingText: string,
  items: readonly FieldGuideTocItem[],
  x: number,
  width: number,
  topY: number,
  bottomY: number,
): string {
  const cleanHeading = headingText.trim().length > 0 ? headingText.trim().toUpperCase() : "INSIDE";
  const heading = `<text x="${fmt(x)}" y="${fmt(topY + 28)}" fill="${P.vermilionInk}" font-family="${CHART_TYPOGRAPHY.fontFamily}" font-size="28" font-weight="700" letter-spacing="0.1em">${escapeXml(cleanHeading)}</text>`;
  const visible = items.slice(0, 8);
  const availH = bottomY - (topY + 62);
  const rowH = visible.length > 0 ? Math.min(92, Math.floor(availH / visible.length)) : 80;
  const rows = visible
    .map((item, idx) => {
      const y = topY + 68 + idx * rowH;
      const baselineY = y + Math.floor(rowH * 0.56);
      const numDisplay = truncateLineToWidth(item.number, 68, 32);
      const labelDisplay = truncateLineToWidth(item.label, width - 86, 32);
      const divider =
        idx < visible.length - 1
          ? `<line x1="${fmt(x)}" y1="${fmt(y + rowH)}" x2="${fmt(x + width)}" y2="${fmt(y + rowH)}" stroke="${P.hairlineSoft}" stroke-width="2"/>`
          : "";
      return (
        `<g data-role="fg-toc-item">` +
        `<text x="${fmt(x)}" y="${fmt(baselineY)}" fill="${P.vermilionInk}" font-family="${CHART_TYPOGRAPHY.fontFamily}" font-size="32" font-weight="700" font-variant-numeric="tabular-nums">${escapeXml(numDisplay)}</text>` +
        `<text x="${fmt(x + 76)}" y="${fmt(baselineY)}" fill="${P.inkPrimary}" font-family="${CHART_TYPOGRAPHY.fontFamily}" font-size="32" font-weight="600">${escapeXml(labelDisplay)}</text>` +
        divider +
        `</g>`
      );
    })
    .join("");
  return `<g data-role="fg-cover-toc">${heading}${rows}</g>`;
}

export function renderFieldGuideCoverBody(
  spec: FieldGuideSlideChartSpec,
  m: FieldGuideFrameMetrics,
): string {
  const splitTopY = 1028;
  const splitBottomY = 1806;
  const gutter = 72;
  const leftW = Math.floor((m.contentWidth - gutter) * 0.48);
  const rightW = m.contentWidth - gutter - leftW;
  const rightX = m.contentLeft + leftW + gutter;
  const dividerX = m.contentLeft + leftW + gutter / 2;

  const topRule = `<line x1="${fmt(m.contentLeft)}" y1="1008" x2="${fmt(m.contentRight)}" y2="1008" stroke="${P.hairline}" stroke-width="2"/>`;
  const verticalRule = `<line x1="${fmt(dividerX)}" y1="${String(splitTopY + 6)}" x2="${fmt(dividerX)}" y2="${String(splitBottomY)}" stroke="${P.hairline}" stroke-width="2.5"/>`;

  return (
    renderCoverHero(spec, m) +
    renderCoverPipeline(spec.pipelineSteps ?? [], m) +
    topRule +
    renderSummaryColumn(
      spec.summaryParagraphs ?? [],
      m.contentLeft,
      leftW,
      splitTopY,
      splitBottomY,
    ) +
    verticalRule +
    renderTocColumn(
      spec.tocHeading ?? "INSIDE",
      spec.tocItems ?? [],
      rightX,
      rightW,
      splitTopY,
      splitBottomY,
    )
  );
}
