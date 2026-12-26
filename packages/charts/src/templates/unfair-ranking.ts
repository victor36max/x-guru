import { renderChartDocument, type FrameLayout } from "../frame.js";
import {
  clamp,
  escapeXml,
  estimateTextWidthPx,
  fmt,
  renderMultilineText,
  wrapText,
} from "../text-utils.js";
import { CHART_COLORS, CHART_TYPOGRAPHY, getTonePalette, type TonePalette } from "../tokens.js";
import type { ChartTone, RankingItem, UnfairRankingChartSpec } from "../types.js";

function resolveRankingTone(item: RankingItem, index: number): ChartTone {
  if (item.tone !== undefined) {
    return item.tone;
  }
  if (item.debatable === true) {
    return "amber";
  }
  return index === 0 ? "cobalt" : "neutral";
}

function resolveRowBorder(isDebatable: boolean, isFirst: boolean, defaultBorder: string): string {
  if (isDebatable) {
    return CHART_COLORS.signalAmber;
  }
  return isFirst ? CHART_COLORS.transitCobalt : defaultBorder;
}

function resolveBadgeColors(
  isDebatable: boolean,
  isFirst: boolean,
  palette: TonePalette,
): { readonly fill: string; readonly textFill: string } {
  if (isDebatable) {
    return { fill: CHART_COLORS.signalAmber, textFill: CHART_COLORS.midnightRail };
  }
  if (isFirst) {
    return { fill: CHART_COLORS.transitCobalt, textFill: CHART_COLORS.porcelainSurface };
  }
  return { fill: palette.fill, textFill: palette.textOnFill };
}

function renderScoreBar(
  score: number | undefined,
  leftX: number,
  rightX: number,
  y: number,
  rowHeight: number,
  trackBg: string,
  barFill: string,
): string {
  if (score === undefined || !Number.isFinite(score)) {
    return "";
  }
  const trackY = y + rowHeight - 28;
  const trackW = rightX - leftX;
  const fillW = (trackW * clamp(score, 0, 100)) / 100;
  const fillBar =
    fillW > 0
      ? `<rect x="${fmt(leftX)}" y="${fmt(trackY)}" width="${fmt(Math.max(fillW, 12))}" height="12" rx="6" fill="${barFill}"/>`
      : "";
  return `<rect x="${fmt(leftX)}" y="${fmt(trackY)}" width="${fmt(trackW)}" height="12" rx="6" fill="${trackBg}"/>${fillBar}`;
}

function renderRankingTextBlock(options: {
  readonly item: RankingItem;
  readonly isDebatable: boolean;
  readonly isFirst: boolean;
  readonly textLeftX: number;
  readonly textMaxW: number;
  readonly y: number;
  readonly rowHeight: number;
  readonly layout: FrameLayout;
  readonly palette: TonePalette;
}): string {
  const { item, isDebatable, isFirst, textLeftX, textMaxW, y, rowHeight, layout, palette } =
    options;
  const hasNote = item.note !== undefined && item.note.trim().length > 0;
  const hasScore = item.score !== undefined && Number.isFinite(item.score);
  const labelFontSize = rowHeight >= 170 ? 44 : 38;
  const labelDisplay =
    wrapText(item.label, Math.max(220, textMaxW - (isDebatable ? 176 : 0)), labelFontSize, 1)[0] ??
    item.label;
  const labelY =
    hasNote || hasScore ? y + Math.round(rowHeight * 0.37) : y + Math.round(rowHeight * 0.58);
  const pillX =
    textLeftX + Math.min(estimateTextWidthPx(labelDisplay, labelFontSize) + 20, textMaxW - 168);
  const debatedPill = isDebatable
    ? `<rect x="${fmt(pillX)}" y="${fmt(labelY - 34)}" width="164" height="40" rx="20" fill="${CHART_COLORS.signalAmber}"/><text x="${fmt(pillX + 82)}" y="${fmt(labelY - 5)}" fill="${CHART_COLORS.midnightRail}" font-family="${CHART_TYPOGRAPHY.fontFamily}" font-size="26" font-weight="700" text-anchor="middle" letter-spacing="0.04em">DEBATED</text>`
    : "";
  const noteSvg =
    hasNote && item.note !== undefined
      ? renderMultilineText({
          lines: wrapText(item.note, textMaxW, 32, 1),
          x: textLeftX,
          y: labelY + 44,
          lineHeightPx: 38,
          fontSizePx: 32,
          fontWeight: 600,
          fill: layout.theme.textSecondary,
        })
      : "";
  const valueText = (item.valueLabel ?? "").trim();
  const valueSvg =
    valueText.length > 0
      ? `<text x="${fmt(layout.contentRight - 28)}" y="${fmt(hasScore ? y + Math.round(rowHeight * 0.45) : y + Math.round(rowHeight * 0.58))}" fill="${isDebatable || isFirst ? palette.ink : layout.theme.textPrimary}" font-family="${CHART_TYPOGRAPHY.fontFamily}" font-size="42" font-weight="700" text-anchor="end" font-variant-numeric="tabular-nums">${escapeXml(valueText)}</text>`
      : "";

  return `<text x="${fmt(textLeftX)}" y="${fmt(labelY)}" fill="${layout.theme.textPrimary}" font-family="${CHART_TYPOGRAPHY.fontFamily}" font-size="${String(labelFontSize)}" font-weight="700" text-anchor="start">${escapeXml(labelDisplay)}</text>${debatedPill}${noteSvg}${valueSvg}`;
}

function renderRankingRow(
  item: RankingItem,
  index: number,
  y: number,
  rowHeight: number,
  layout: FrameLayout,
): string {
  const { theme, contentLeft, contentRight, contentWidth } = layout;
  const palette = getTonePalette(resolveRankingTone(item, index), theme.mode);
  const isDebatable = item.debatable === true;
  const isFirst = index === 0;
  const badgeColors = resolveBadgeColors(isDebatable, isFirst, palette);
  const rankStr = String(item.rank).trim();
  const badgeSize = clamp(rowHeight - 40, 88, 128);
  const badgeX = contentLeft + 24;
  const badgeY = y + (rowHeight - badgeSize) / 2;
  const valueText = (item.valueLabel ?? "").trim();
  const valueReserve =
    valueText.length > 0 ? clamp(Math.ceil(estimateTextWidthPx(valueText, 42) + 44), 160, 380) : 24;
  const textLeftX = badgeX + badgeSize + 28;
  const textBlock = renderRankingTextBlock({
    item,
    isDebatable,
    isFirst,
    textLeftX,
    textMaxW: contentRight - 28 - valueReserve - textLeftX,
    y,
    rowHeight,
    layout,
    palette,
  });

  return (
    `<g data-role="ranking-row" data-rank="${escapeXml(rankStr)}" data-debatable="${isDebatable ? "true" : "false"}">` +
    `<rect x="${fmt(contentLeft)}" y="${fmt(y)}" width="${fmt(contentWidth)}" height="${fmt(rowHeight)}" rx="18" fill="${isFirst ? theme.highlightRowBg : theme.panelBg}" stroke="${resolveRowBorder(isDebatable, isFirst, theme.border)}" stroke-width="${isDebatable || isFirst ? "3.5" : "2.5"}"/>` +
    `<rect x="${fmt(badgeX)}" y="${fmt(badgeY)}" width="${fmt(badgeSize)}" height="${fmt(badgeSize)}" rx="14" fill="${badgeColors.fill}"/>` +
    `<text x="${fmt(badgeX + badgeSize / 2)}" y="${fmt(badgeY + badgeSize / 2 + 16)}" fill="${badgeColors.textFill}" font-family="${CHART_TYPOGRAPHY.fontFamily}" font-size="46" font-weight="700" text-anchor="middle" font-variant-numeric="tabular-nums">${escapeXml(rankStr)}</text>` +
    textBlock +
    renderScoreBar(
      item.score,
      textLeftX,
      contentRight - 28,
      y,
      rowHeight,
      theme.gridLine,
      badgeColors.fill,
    ) +
    `</g>`
  );
}

function renderRankingBody(spec: UnfairRankingChartSpec, layout: FrameLayout): string {
  const { theme, contentLeft, contentRight, contentWidth, contentTop, contentHeight } = layout;
  const metricText = (spec.metricLabel ?? "").trim();
  const hasHeader = metricText.length > 0;
  const headerReserve = hasHeader ? 64 : 0;

  const headerSvg = hasHeader
    ? `<text x="${fmt(contentLeft)}" y="${fmt(contentTop + 34)}" fill="${theme.textSecondary}" font-family="${CHART_TYPOGRAPHY.fontFamily}" font-size="32" font-weight="700" letter-spacing="0.06em">RANKED ORDER</text>` +
      `<text x="${fmt(contentRight)}" y="${fmt(contentTop + 34)}" fill="${theme.textSecondary}" font-family="${CHART_TYPOGRAPHY.fontFamily}" font-size="32" font-weight="700" text-anchor="end" letter-spacing="0.06em">${escapeXml(metricText.toUpperCase())}</text>`
    : "";

  const items = spec.items.slice(0, 8);
  if (items.length === 0) {
    return (
      headerSvg +
      `<rect x="${fmt(contentLeft)}" y="${fmt(contentTop + headerReserve)}" width="${fmt(contentWidth)}" height="180" rx="18" fill="${theme.panelBg}" stroke="${theme.border}" stroke-width="3"/>` +
      `<text x="${fmt(contentLeft + contentWidth / 2)}" y="${fmt(contentTop + headerReserve + 102)}" fill="${theme.textSecondary}" font-family="${CHART_TYPOGRAPHY.fontFamily}" font-size="36" font-weight="600" text-anchor="middle">Add ranking items to populate this card</text>`
    );
  }

  const availableH = contentHeight - headerReserve - 8;
  const gap = items.length >= 7 ? 18 : 26;
  const availableRowHeight = Math.floor((availableH - gap * (items.length - 1)) / items.length);
  const rowHeight = Math.max(1, Math.min(availableRowHeight, 250));
  const startY = contentTop + headerReserve + 8;

  const rowsSvg = items
    .map((item, idx) =>
      renderRankingRow(item, idx, startY + idx * (rowHeight + gap), rowHeight, layout),
    )
    .join("");
  return `${headerSvg}${rowsSvg}`;
}

export function renderUnfairRankingSvg(spec: UnfairRankingChartSpec): string {
  return renderChartDocument(spec, (layout) => renderRankingBody(spec, layout));
}
