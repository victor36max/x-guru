import { renderChartDocument, type FrameLayout } from "../frame.js";
import {
  clamp,
  escapeXml,
  estimateTextWidthPx,
  fmt,
  renderMultilineText,
  truncateLineToWidth,
  wrapText,
} from "../text-utils.js";
import { CHART_COLORS, CHART_TYPOGRAPHY, getTonePalette } from "../tokens.js";
import type { ChartTone, PriceBreakdownChartSpec, PriceBreakdownItem } from "../types.js";

const DEFAULT_SEGMENT_TONES: readonly ChartTone[] = [
  "cobalt",
  "green",
  "amber",
  "scarlet",
  "neutral",
];

function resolveItemTone(item: PriceBreakdownItem, index: number): ChartTone {
  if (item.tone !== undefined) {
    return item.tone;
  }
  if (item.highlight === true) {
    return "amber";
  }
  return DEFAULT_SEGMENT_TONES[index % DEFAULT_SEGMENT_TONES.length] ?? "cobalt";
}

function formatAutoShare(amount: number, totalPositive: number): string {
  if (totalPositive <= 0 || amount <= 0) {
    return "0%";
  }
  const pct = (amount / totalPositive) * 100;
  return pct < 1 ? "<1%" : `${String(Math.round(pct))}%`;
}

function renderTotalBanner(
  spec: PriceBreakdownChartSpec,
  layout: FrameLayout,
  compact: boolean,
): string {
  const { theme, contentLeft, contentRight, contentWidth, contentTop } = layout;
  const heroHeight = compact ? 168 : 196;
  const labelY = compact ? contentTop + 66 : contentTop + 78;
  const unitY = compact ? contentTop + 116 : contentTop + 132;
  const valueY = compact ? contentTop + 108 : contentTop + 124;
  const unitSvg =
    spec.unit !== undefined && spec.unit.trim().length > 0
      ? `<text x="${fmt(contentLeft + 44)}" y="${fmt(unitY)}" fill="${theme.textSecondary}" font-family="${CHART_TYPOGRAPHY.fontFamily}" font-size="32" font-weight="600">${escapeXml(spec.unit.trim())}</text>`
      : "";

  return (
    `<g data-role="price-total">` +
    `<rect x="${fmt(contentLeft)}" y="${fmt(contentTop)}" width="${fmt(contentWidth)}" height="${String(heroHeight)}" rx="20" fill="${theme.panelBg}" stroke="${theme.border}" stroke-width="3"/>` +
    `<rect x="${fmt(contentLeft)}" y="${fmt(contentTop)}" width="14" height="${String(heroHeight)}" rx="7" fill="${CHART_COLORS.transitCobalt}"/>` +
    `<text x="${fmt(contentLeft + 44)}" y="${fmt(labelY)}" fill="${theme.textSecondary}" font-family="${CHART_TYPOGRAPHY.fontFamily}" font-size="34" font-weight="700" letter-spacing="0.06em">${escapeXml(spec.totalLabel.trim().toUpperCase())}</text>` +
    unitSvg +
    `<text x="${fmt(contentRight - 40)}" y="${fmt(valueY)}" fill="${theme.textPrimary}" font-family="${CHART_TYPOGRAPHY.fontFamily}" font-size="76" font-weight="700" text-anchor="end" font-variant-numeric="tabular-nums">${escapeXml(spec.totalValue.trim())}</text>` +
    `</g>`
  );
}

function renderStackedBar(
  items: readonly PriceBreakdownItem[],
  totalPositive: number,
  y: number,
  barHeight: number,
  layout: FrameLayout,
): string {
  const positiveItems = items
    .map((item, idx) => ({ item, idx }))
    .filter((entry) => Number.isFinite(entry.item.amount) && entry.item.amount > 0);
  const segGap = 6;
  const usableBarW = layout.contentWidth - segGap * Math.max(positiveItems.length - 1, 0);
  let segX = layout.contentLeft;

  const rects = positiveItems.map((entry, segIdx) => {
    const isLast = segIdx === positiveItems.length - 1;
    const rawW = (entry.item.amount / totalPositive) * usableBarW;
    const segW = isLast ? Math.max(layout.contentRight - segX, 12) : Math.max(rawW, 12);
    const palette = getTonePalette(resolveItemTone(entry.item, entry.idx), layout.theme.mode);
    const rect = `<rect x="${fmt(segX)}" y="${fmt(y)}" width="${fmt(segW)}" height="${String(barHeight)}" rx="10" fill="${palette.fill}"/>`;
    segX += segW + segGap;
    return rect;
  });
  return `<g data-role="breakdown-bar">${rects.join("")}</g>`;
}

function renderBreakdownRightMetric(
  valueText: string,
  shareText: string,
  sharePillW: number,
  y: number,
  rowHeight: number,
  layout: FrameLayout,
  palette: ReturnType<typeof getTonePalette>,
): string {
  const sharePillX = layout.contentRight - 24 - sharePillW;
  const sharePillY = y + (rowHeight - 50) / 2;
  return (
    `<rect x="${fmt(sharePillX)}" y="${fmt(sharePillY)}" width="${fmt(sharePillW)}" height="50" rx="25" fill="${layout.theme.recessedBg}" stroke="${palette.border}" stroke-width="2.5"/>` +
    `<text x="${fmt(sharePillX + sharePillW / 2)}" y="${fmt(sharePillY + 36)}" fill="${palette.ink}" font-family="${CHART_TYPOGRAPHY.fontFamily}" font-size="32" font-weight="700" text-anchor="middle" font-variant-numeric="tabular-nums">${escapeXml(shareText)}</text>` +
    `<text x="${fmt(sharePillX - 24)}" y="${fmt(y + rowHeight / 2 + 15)}" fill="${layout.theme.textPrimary}" font-family="${CHART_TYPOGRAPHY.fontFamily}" font-size="44" font-weight="700" text-anchor="end" font-variant-numeric="tabular-nums">${escapeXml(valueText)}</text>`
  );
}

function renderBreakdownNote(
  note: string | undefined,
  textLeftX: number,
  labelY: number,
  textMaxW: number,
  fill: string,
): string {
  if (note === undefined || note.trim().length === 0) {
    return "";
  }
  return renderMultilineText({
    lines: wrapText(note, textMaxW, 32, 1),
    x: textLeftX,
    y: labelY + 42,
    lineHeightPx: 38,
    fontSizePx: 32,
    fontWeight: 600,
    fill,
  });
}

function renderBreakdownRow(
  item: PriceBreakdownItem,
  index: number,
  y: number,
  rowHeight: number,
  totalPositive: number,
  layout: FrameLayout,
): string {
  const { theme, contentLeft, contentWidth } = layout;
  const palette = getTonePalette(resolveItemTone(item, index), theme.mode);
  const isHighlight = item.highlight === true;
  const shareText =
    item.shareLabel !== undefined && item.shareLabel.trim().length > 0
      ? item.shareLabel.trim()
      : formatAutoShare(item.amount, totalPositive);
  const sharePillW = clamp(Math.ceil(estimateTextWidthPx(shareText, 32) + 36), 108, 220);
  const shareDisplay = truncateLineToWidth(shareText, sharePillW - 36, 32);
  const valueText = item.formattedValue.trim();
  const valueW = clamp(Math.ceil(estimateTextWidthPx(valueText, 44) + 32), 140, 380);
  const textLeftX = contentLeft + 62;
  const textMaxW = Math.max(220, contentWidth - 62 - (sharePillW + valueW + 44) - 24);
  const hasNote = item.note !== undefined && item.note.trim().length > 0;
  const labelDisplay = wrapText(item.label, textMaxW, 40, 1)[0] ?? item.label;
  const labelY = hasNote ? y + Math.round(rowHeight * 0.42) : y + Math.round(rowHeight * 0.59);
  const highlightBar = isHighlight
    ? `<rect x="${fmt(contentLeft)}" y="${fmt(y)}" width="12" height="${fmt(rowHeight)}" rx="6" fill="${palette.fill}"/>`
    : "";
  const noteSvg = renderBreakdownNote(item.note, textLeftX, labelY, textMaxW, theme.textSecondary);
  const metricSvg = renderBreakdownRightMetric(
    valueText,
    shareDisplay,
    sharePillW,
    y,
    rowHeight,
    layout,
    palette,
  );
  return `<g data-role="breakdown-item" data-highlight="${isHighlight ? "true" : "false"}"><rect x="${fmt(contentLeft)}" y="${fmt(y)}" width="${fmt(contentWidth)}" height="${fmt(rowHeight)}" rx="16" fill="${isHighlight ? theme.highlightRowBg : theme.panelBg}" stroke="${isHighlight ? palette.border : theme.border}" stroke-width="${isHighlight ? "3.5" : "2.5"}"/>${highlightBar}<circle cx="${fmt(contentLeft + 34)}" cy="${fmt(y + rowHeight / 2)}" r="11" fill="${palette.fill}"/><text x="${fmt(textLeftX)}" y="${fmt(labelY)}" fill="${theme.textPrimary}" font-family="${CHART_TYPOGRAPHY.fontFamily}" font-size="40" font-weight="700" text-anchor="start">${escapeXml(labelDisplay)}</text>${noteSvg}${metricSvg}</g>`;
}

function renderBreakdownBody(spec: PriceBreakdownChartSpec, layout: FrameLayout): string {
  const { theme, contentLeft, contentWidth, contentTop, contentBottom } = layout;
  const items = spec.items.slice(0, 8);
  const compact = items.length >= 7;
  const totalPositive = items.reduce(
    (sum, item) => (Number.isFinite(item.amount) && item.amount > 0 ? sum + item.amount : sum),
    0,
  );
  const heroHeight = compact ? 168 : 196;
  const heroGap = compact ? 24 : 32;
  const heroSvg = renderTotalBanner(spec, layout, compact);
  let cursorY = contentTop + heroHeight + heroGap;
  const showBar = spec.showStackedBar !== false && items.length > 0 && totalPositive > 0;
  const barHeight = compact ? 40 : 46;
  const barGap = compact ? 24 : 32;
  const barSvg = showBar ? renderStackedBar(items, totalPositive, cursorY, barHeight, layout) : "";
  if (showBar) {
    cursorY += barHeight + barGap;
  }

  if (items.length === 0) {
    return (
      heroSvg +
      `<rect x="${fmt(contentLeft)}" y="${fmt(cursorY)}" width="${fmt(contentWidth)}" height="180" rx="18" fill="${theme.panelBg}" stroke="${theme.border}" stroke-width="3"/>` +
      `<text x="${fmt(contentLeft + contentWidth / 2)}" y="${fmt(cursorY + 102)}" fill="${theme.textSecondary}" font-family="${CHART_TYPOGRAPHY.fontFamily}" font-size="36" font-weight="600" text-anchor="middle">Add line items to show the breakdown</text>`
    );
  }

  const gap = compact ? 14 : 24;
  const availableRowHeight = Math.floor(
    (contentBottom - cursorY - gap * (items.length - 1)) / items.length,
  );
  const rowHeight = Math.max(1, Math.min(availableRowHeight, 220));
  const rowsSvg = items
    .map((item, idx) =>
      renderBreakdownRow(
        item,
        idx,
        cursorY + idx * (rowHeight + gap),
        rowHeight,
        totalPositive,
        layout,
      ),
    )
    .join("");

  return `${heroSvg}${barSvg}${rowsSvg}`;
}

export function renderPriceBreakdownSvg(spec: PriceBreakdownChartSpec): string {
  return renderChartDocument(spec, (layout) => renderBreakdownBody(spec, layout));
}
