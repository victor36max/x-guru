import {
  clamp,
  escapeXml,
  fmt,
  renderMultilineText,
  truncateLineToWidth,
  wrapText,
} from "../text-utils.js";
import { CHART_TYPOGRAPHY, EDITORIAL_PAPER_COLORS as P } from "../tokens.js";
import type {
  FieldGuideVisualBar,
  FieldGuideVisualBlock,
  FieldGuideVisualCallout,
  FieldGuideVisualComparison,
  FieldGuideVisualFlowNode,
} from "../types.js";
import { computeComparisonSideLayout } from "./field-guide-layout.js";

export interface VisualBlockBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

function renderBarsVisual(
  bars: readonly FieldGuideVisualBar[],
  box: VisualBlockBox,
  hasCaption: boolean,
): string {
  const visible = bars.slice(0, 4);
  if (visible.length === 0) {
    return "";
  }
  const padX = 40;
  const topY = box.y + 34;
  const usableH = box.height - (hasCaption ? 96 : 62);
  const rowGap = 18;
  const rowH = Math.floor((usableH - rowGap * (visible.length - 1)) / visible.length);
  const labelW = Math.floor((box.width - padX * 2) * 0.36);
  const valueW = 170;
  const trackX = box.x + padX + labelW + 20;
  const trackW = Math.max(180, box.width - padX * 2 - labelW - valueW - 40);

  return visible
    .map((bar, idx) => {
      const y = topY + idx * (rowH + rowGap);
      const midY = y + rowH / 2;
      const barH = clamp(Math.floor(rowH * 0.56), 28, 44);
      const barY = midY - barH / 2;
      const pct = clamp(bar.score, 0, 100) / 100;
      const fillW = Math.max(pct > 0 ? 18 : 0, Math.round(trackW * pct));
      const fill = bar.accent === true ? P.vermilionAccent : P.inkPrimary;
      const valueFill = bar.accent === true ? P.vermilionInk : P.inkPrimary;
      const labelDisplay = truncateLineToWidth(bar.label, labelW, 32);
      const valDisplay = truncateLineToWidth(bar.valueLabel, valueW, 32);
      return (
        `<g data-role="fg-visual-bar">` +
        `<text x="${fmt(box.x + padX)}" y="${fmt(midY + 11)}" fill="${P.inkPrimary}" font-family="${CHART_TYPOGRAPHY.fontFamily}" font-size="32" font-weight="600">${escapeXml(labelDisplay)}</text>` +
        `<rect x="${fmt(trackX)}" y="${fmt(barY)}" width="${fmt(trackW)}" height="${fmt(barH)}" rx="8" fill="${P.paperRecessed}"/>` +
        (fillW > 0
          ? `<rect x="${fmt(trackX)}" y="${fmt(barY)}" width="${fmt(fillW)}" height="${fmt(barH)}" rx="8" fill="${fill}"/>`
          : "") +
        `<text x="${fmt(box.x + box.width - padX)}" y="${fmt(midY + 11)}" fill="${valueFill}" font-family="${CHART_TYPOGRAPHY.fontFamily}" font-size="32" font-weight="700" text-anchor="end" font-variant-numeric="tabular-nums">${escapeXml(valDisplay)}</text>` +
        `</g>`
      );
    })
    .join("");
}

interface ComparisonSideProps {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly label: string;
  readonly value: string;
  readonly sub: string | undefined;
  readonly accent: boolean;
  readonly side: "left" | "right";
}

function renderComparisonSide(p: ComparisonSideProps): string {
  const cx = p.x + p.width / 2;
  const lay = computeComparisonSideLayout(p);
  return (
    `<rect x="${fmt(p.x)}" y="${fmt(p.y)}" width="${fmt(p.width)}" height="${fmt(p.height)}" rx="12" fill="${p.accent ? P.paperBg : P.paperRecessed}" stroke="${p.accent ? P.vermilionAccent : P.hairline}" stroke-width="${p.accent ? "3" : "2"}" data-role="fg-comp-${p.side}-card"/>` +
    `<text x="${fmt(cx)}" y="${fmt(lay.labelY)}" fill="${p.accent ? P.vermilionInk : P.inkSecondary}" font-family="${CHART_TYPOGRAPHY.fontFamily}" font-size="26" font-weight="700" text-anchor="middle" letter-spacing="0.08em" data-role="fg-comp-${p.side}-label">${escapeXml(lay.labelDisplay)}</text>` +
    renderMultilineText({
      lines: lay.valLines,
      x: cx,
      y: lay.valStartY,
      lineHeightPx: lay.valLineH,
      fontSizePx: lay.valFontSize,
      fontWeight: 700,
      fill: p.accent ? P.vermilionAccent : P.inkPrimary,
      anchor: "middle",
      tabularNums: true,
      dataRole: `fg-comp-${p.side}-value`,
    }) +
    renderMultilineText({
      lines: lay.subLines,
      x: cx,
      y: lay.subStartY,
      lineHeightPx: lay.subLineH,
      fontSizePx: lay.subFontSize,
      fontWeight: 600,
      fill: P.inkSecondary,
      anchor: "middle",
      dataRole: `fg-comp-${p.side}-sub`,
    })
  );
}

function renderComparisonVisual(
  comp: FieldGuideVisualComparison,
  box: VisualBlockBox,
  hasCaption: boolean,
): string {
  const padX = 36;
  const topY = box.y + 28;
  const cardH = box.height - (hasCaption ? 86 : 56);
  const gutter = 56;
  const sideW = (box.width - padX * 2 - gutter) / 2;
  const leftX = box.x + padX;
  const midX = box.x + box.width / 2;
  const midY = topY + cardH / 2;
  const leftSide = renderComparisonSide({
    x: leftX,
    y: topY,
    width: sideW,
    height: cardH,
    label: comp.leftLabel,
    value: comp.leftValue,
    sub: comp.leftSub,
    accent: false,
    side: "left",
  });
  const rightSide = renderComparisonSide({
    x: leftX + sideW + gutter,
    y: topY,
    width: sideW,
    height: cardH,
    label: comp.rightLabel,
    value: comp.rightValue,
    sub: comp.rightSub,
    accent: true,
    side: "right",
  });
  return (
    `<g data-role="fg-visual-comparison">${leftSide}${rightSide}` +
    `<circle cx="${fmt(midX)}" cy="${fmt(midY)}" r="30" fill="${P.inkPrimary}" stroke="${P.paperCard}" stroke-width="5"/>` +
    `<text x="${fmt(midX)}" y="${fmt(midY + 10)}" fill="${P.vermilionTextOnFill}" font-family="${CHART_TYPOGRAPHY.fontFamily}" font-size="26" font-weight="700" text-anchor="middle">VS</text></g>`
  );
}

function renderFlowArrow(x1: number, x2: number, midY: number): string {
  return (
    `<line x1="${fmt(x1)}" y1="${fmt(midY)}" x2="${fmt(x2 - 8)}" y2="${fmt(midY)}" stroke="${P.inkPrimary}" stroke-width="3.5"/>` +
    `<path d="M ${fmt(x2 - 18)} ${fmt(midY - 10)} L ${fmt(x2 - 4)} ${fmt(midY)} L ${fmt(x2 - 18)} ${fmt(midY + 10)}" fill="none" stroke="${P.inkPrimary}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>`
  );
}

function renderFlowNodeCard(
  node: FieldGuideVisualFlowNode,
  idx: number,
  x: number,
  topY: number,
  nodeW: number,
  cardH: number,
): string {
  const accent = node.accent === true;
  const titleLines = wrapText(node.label, nodeW - 36, 32, 2);
  const subLines =
    node.sub !== undefined && node.sub.trim().length > 0
      ? wrapText(node.sub, nodeW - 36, 26, 2)
      : [];
  return (
    `<g data-role="fg-visual-flow-node">` +
    `<rect x="${fmt(x)}" y="${fmt(topY)}" width="${fmt(nodeW)}" height="${fmt(cardH)}" rx="12" fill="${accent ? P.paperBg : P.paperRecessed}" stroke="${accent ? P.vermilionAccent : P.hairline}" stroke-width="${accent ? "3" : "2"}"/>` +
    `<rect x="${fmt(x + 20)}" y="${fmt(topY + 20)}" width="56" height="38" rx="8" fill="${accent ? P.vermilionAccent : P.inkPrimary}"/>` +
    `<text x="${fmt(x + 48)}" y="${fmt(topY + 48)}" fill="${P.vermilionTextOnFill}" font-family="${CHART_TYPOGRAPHY.fontFamily}" font-size="26" font-weight="700" text-anchor="middle" font-variant-numeric="tabular-nums">${String(idx + 1).padStart(2, "0")}</text>` +
    renderMultilineText({
      lines: titleLines,
      x: x + 20,
      y: topY + 104,
      lineHeightPx: 40,
      fontSizePx: 32,
      fontWeight: 700,
      fill: P.inkPrimary,
    }) +
    renderMultilineText({
      lines: subLines,
      x: x + 20,
      y: topY + 104 + Math.max(titleLines.length, 1) * 40 + 14,
      lineHeightPx: 34,
      fontSizePx: 26,
      fontWeight: 600,
      fill: P.inkSecondary,
    }) +
    `</g>`
  );
}

function renderFlowVisual(
  nodes: readonly FieldGuideVisualFlowNode[],
  box: VisualBlockBox,
  hasCaption: boolean,
): string {
  const visible = nodes.slice(0, 4);
  if (visible.length === 0) return "";
  const padX = 36;
  const topY = box.y + 34;
  const cardH = box.height - (hasCaption ? 96 : 68);
  const arrowGap = 46;
  const nodeW =
    (box.width - padX * 2 - arrowGap * Math.max(visible.length - 1, 0)) / visible.length;
  const midY = topY + cardH / 2;

  return visible
    .map((node, idx) => {
      const x = box.x + padX + idx * (nodeW + arrowGap);
      const arrow =
        idx < visible.length - 1
          ? renderFlowArrow(x + nodeW + 6, x + nodeW + arrowGap - 6, midY)
          : "";
      return `${renderFlowNodeCard(node, idx, x, topY, nodeW, cardH)}${arrow}`;
    })
    .join("");
}

function renderCalloutVisual(
  callout: FieldGuideVisualCallout,
  box: VisualBlockBox,
  hasCaption: boolean,
): string {
  const cx = box.x + box.width / 2;
  const usableH = box.height - (hasCaption ? 46 : 0);
  const badgeText = callout.badge?.trim().toUpperCase();
  const badgeSvg =
    badgeText !== undefined && badgeText.length > 0
      ? `<rect x="${fmt(cx - 170)}" y="${fmt(box.y + 30)}" width="340" height="44" rx="22" fill="${P.vermilionAccent}"/>` +
        `<text x="${fmt(cx)}" y="${fmt(box.y + 61)}" fill="${P.vermilionTextOnFill}" font-family="${CHART_TYPOGRAPHY.fontFamily}" font-size="26" font-weight="700" text-anchor="middle" letter-spacing="0.08em">${escapeXml(truncateLineToWidth(badgeText, 300, 26))}</text>`
      : "";
  const statLines = wrapText(callout.stat, box.width - 100, 84, 1);
  const capLines = wrapText(callout.caption, box.width - 120, 34, 2);

  return (
    `<g data-role="fg-visual-callout">` +
    badgeSvg +
    renderMultilineText({
      lines: statLines,
      x: cx,
      y: box.y + (badgeSvg.length > 0 ? 182 : Math.round(usableH * 0.48)),
      lineHeightPx: 92,
      fontSizePx: 84,
      fontWeight: 700,
      fill: P.inkPrimary,
      anchor: "middle",
      tabularNums: true,
    }) +
    renderMultilineText({
      lines: capLines,
      x: cx,
      y: box.y + (badgeSvg.length > 0 ? 246 : Math.round(usableH * 0.72)),
      lineHeightPx: 44,
      fontSizePx: 34,
      fontWeight: 600,
      fill: P.inkSecondary,
      anchor: "middle",
    }) +
    `</g>`
  );
}

function renderVisualInner(v: FieldGuideVisualBlock, b: VisualBlockBox, cap: boolean): string {
  if (v.kind === "bars") return renderBarsVisual(v.bars ?? [], b, cap);
  if (v.kind === "comparison")
    return v.comparison === undefined ? "" : renderComparisonVisual(v.comparison, b, cap);
  if (v.kind === "flow") return renderFlowVisual(v.flow ?? [], b, cap);
  return v.callout === undefined ? "" : renderCalloutVisual(v.callout, b, cap);
}

export function renderFieldGuideVisualBlock(
  visual: FieldGuideVisualBlock | undefined,
  box: VisualBlockBox,
): string {
  const card = `<rect x="${fmt(box.x)}" y="${fmt(box.y)}" width="${fmt(box.width)}" height="${fmt(box.height)}" rx="14" fill="${P.paperCard}" stroke="${P.hairline}" stroke-width="2.5"/>`;
  if (visual === undefined) return card;
  const caption = visual.caption?.trim();
  const hasCaption = caption !== undefined && caption.length > 0;
  const inner = renderVisualInner(visual, box, hasCaption);
  const captionSvg = hasCaption
    ? `<text x="${fmt(box.x + box.width - 36)}" y="${fmt(box.y + box.height - 20)}" fill="${P.inkSecondary}" font-family="${CHART_TYPOGRAPHY.fontFamily}" font-size="26" font-weight="600" text-anchor="end">${escapeXml(truncateLineToWidth(caption, box.width - 72, 26))}</text>`
    : "";
  return `<g data-role="fg-visual-block" data-visual-kind="${visual.kind}">${card}${inner}${captionSvg}</g>`;
}
