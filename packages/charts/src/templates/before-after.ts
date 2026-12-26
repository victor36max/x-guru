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
import {
  CHART_COLORS,
  CHART_TYPOGRAPHY,
  getTonePalette,
  type ChartThemePalette,
} from "../tokens.js";
import type { BeforeAfterChartSpec, BeforeAfterPanel, ChartTone } from "../types.js";

function renderPanelBullets(
  points: readonly string[],
  x: number,
  startY: number,
  maxBottomY: number,
  innerWidth: number,
  dotFill: string,
  textFill: string,
): string {
  let cursorY = startY;
  const rendered: string[] = [];
  for (const pointText of points.slice(0, 6)) {
    if (cursorY > maxBottomY) {
      break;
    }
    const wrapped = wrapText(pointText, innerWidth - 44, 36, 2);
    const bullet =
      `<circle cx="${fmt(x + 10)}" cy="${fmt(cursorY - 12)}" r="9" fill="${dotFill}"/>` +
      renderMultilineText({
        lines: wrapped,
        x: x + 38,
        y: cursorY,
        lineHeightPx: 46,
        fontSizePx: 36,
        fontWeight: 600,
        fill: textFill,
      });
    rendered.push(bullet);
    cursorY += wrapped.length * 46 + 34;
  }
  return rendered.join("");
}

function renderPanelHeader(
  panel: BeforeAfterPanel,
  x: number,
  headerY: number,
  cardWidth: number,
  innerPad: number,
  sideRole: "before" | "after",
  palette: ReturnType<typeof getTonePalette>,
  theme: ChartThemePalette,
): string {
  const innerWidth = cardWidth - innerPad * 2;
  const labelPad = 48;
  const datePad = 48;
  const labelText = panel.label.trim().toUpperCase();
  const labelW = clamp(
    Math.ceil(estimateTextWidthPx(labelText, 32) * 1.05 + labelPad),
    148,
    Math.floor(innerWidth * 0.47),
  );
  const labelDisplay = truncateLineToWidth(labelText, Math.floor((labelW - labelPad) / 1.05), 32);
  const dateText = panel.date.trim();
  const dateW = clamp(
    Math.ceil(estimateTextWidthPx(dateText, 32) + datePad),
    148,
    Math.floor(innerWidth * 0.49),
  );
  const dateDisplay = truncateLineToWidth(dateText, dateW - datePad, 32);
  const dateX = x + cardWidth - innerPad - dateW;
  return (
    `<rect x="${fmt(x + innerPad)}" y="${fmt(headerY)}" width="${fmt(labelW)}" height="54" rx="12" fill="${palette.fill}"/>` +
    `<text x="${fmt(x + innerPad + labelW / 2)}" y="${fmt(headerY + 38)}" fill="${palette.textOnFill}" font-family="${CHART_TYPOGRAPHY.fontFamily}" font-size="32" font-weight="700" text-anchor="middle" letter-spacing="0.05em">${escapeXml(labelDisplay)}</text>` +
    `<rect x="${fmt(dateX)}" y="${fmt(headerY)}" width="${fmt(dateW)}" height="54" rx="27" fill="${theme.recessedBg}" stroke="${theme.border}" stroke-width="2.5"/>` +
    `<text x="${fmt(dateX + dateW / 2)}" y="${fmt(headerY + 38)}" fill="${theme.textPrimary}" font-family="${CHART_TYPOGRAPHY.fontFamily}" font-size="32" font-weight="700" text-anchor="middle" font-variant-numeric="tabular-nums" data-role="${sideRole}-date">${escapeXml(dateDisplay)}</text>`
  );
}

function renderComparisonPanel(
  panel: BeforeAfterPanel,
  x: number,
  topY: number,
  cardWidth: number,
  cardHeight: number,
  defaultTone: ChartTone,
  sideRole: "before" | "after",
  theme: ChartThemePalette,
): string {
  const palette = getTonePalette(panel.tone ?? defaultTone, theme.mode);
  const innerPad = 40;
  const innerWidth = cardWidth - innerPad * 2;
  const headerY = topY + 58;
  const headlineY = headerY + 132;
  const headlineLines = wrapText(panel.headline, innerWidth, 56, 2);
  const dividerY = headlineY + Math.max(headlineLines.length - 1, 0) * 68 + 44;
  const headerSvg = renderPanelHeader(
    panel,
    x,
    headerY,
    cardWidth,
    innerPad,
    sideRole,
    palette,
    theme,
  );
  const headlineSvg = renderMultilineText({
    lines: headlineLines,
    x: x + innerPad,
    y: headlineY,
    lineHeightPx: 68,
    fontSizePx: 56,
    fontWeight: 700,
    fill: palette.ink,
    tabularNums: true,
    dataRole: `${sideRole}-headline`,
  });
  const bulletsSvg = renderPanelBullets(
    panel.points,
    x + innerPad,
    dividerY + 62,
    topY + cardHeight - 96,
    innerWidth,
    palette.fill,
    theme.textPrimary,
  );
  return `<g data-role="${sideRole}-panel"><rect x="${fmt(x)}" y="${fmt(topY)}" width="${fmt(cardWidth)}" height="${fmt(cardHeight)}" rx="22" fill="${theme.panelBg}" stroke="${palette.border}" stroke-width="3.5"/><rect x="${fmt(x + innerPad)}" y="${fmt(topY + 20)}" width="${fmt(innerWidth)}" height="10" rx="5" fill="${palette.fill}"/>${headerSvg}${headlineSvg}<line x1="${fmt(x + innerPad)}" y1="${fmt(dividerY)}" x2="${fmt(x + cardWidth - innerPad)}" y2="${fmt(dividerY)}" stroke="${theme.border}" stroke-width="2.5"/>${bulletsSvg}</g>`;
}

function renderBridgeAndDelta(
  centerX: number,
  topY: number,
  cardHeight: number,
  deltaBadge: string | undefined,
  theme: ChartThemePalette,
): string {
  const centerY = topY + cardHeight / 2;
  const arrowSvg =
    `<circle cx="${fmt(centerX)}" cy="${fmt(centerY)}" r="38" fill="${CHART_COLORS.transitCobalt}" stroke="${theme.canvasBg}" stroke-width="8"/>` +
    `<path d="M ${fmt(centerX - 14)} ${fmt(centerY)} L ${fmt(centerX + 12)} ${fmt(centerY)} M ${fmt(centerX + 2)} ${fmt(centerY - 11)} L ${fmt(centerX + 14)} ${fmt(centerY)} L ${fmt(centerX + 2)} ${fmt(centerY + 11)}" fill="none" stroke="${CHART_COLORS.porcelainSurface}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`;

  if (deltaBadge === undefined || deltaBadge.trim().length === 0) {
    return arrowSvg;
  }
  const badgePad = 52;
  const badgeText = deltaBadge.trim().toUpperCase();
  const badgeW = clamp(Math.ceil(estimateTextWidthPx(badgeText, 32) + badgePad), 180, 520);
  const badgeDisplay = truncateLineToWidth(badgeText, badgeW - badgePad, 32);
  const badgeY = topY + cardHeight - 92;
  return (
    arrowSvg +
    `<g data-role="delta-badge">` +
    `<rect x="${fmt(centerX - badgeW / 2)}" y="${fmt(badgeY)}" width="${fmt(badgeW)}" height="56" rx="28" fill="${CHART_COLORS.signalAmber}" stroke="${theme.canvasBg}" stroke-width="6"/>` +
    `<text x="${fmt(centerX)}" y="${fmt(badgeY + 39)}" fill="${CHART_COLORS.midnightRail}" font-family="${CHART_TYPOGRAPHY.fontFamily}" font-size="32" font-weight="700" text-anchor="middle" font-variant-numeric="tabular-nums">${escapeXml(badgeDisplay)}</text>` +
    `</g>`
  );
}

function renderTakeawayBar(takeaway: string | undefined, layout: FrameLayout): string {
  if (takeaway === undefined || takeaway.trim().length === 0) {
    return "";
  }
  const takeawayHeight = 124;
  const y = layout.contentBottom - takeawayHeight;
  const lines = wrapText(takeaway, layout.contentWidth - 76, 36, 2);
  return (
    `<g data-role="takeaway">` +
    `<rect x="${fmt(layout.contentLeft)}" y="${fmt(y)}" width="${fmt(layout.contentWidth)}" height="${String(takeawayHeight)}" rx="16" fill="${layout.theme.panelBg}" stroke="${layout.theme.border}" stroke-width="3"/>` +
    `<rect x="${fmt(layout.contentLeft)}" y="${fmt(y)}" width="12" height="${String(takeawayHeight)}" rx="6" fill="${CHART_COLORS.transitCobalt}"/>` +
    renderMultilineText({
      lines,
      x: layout.contentLeft + 38,
      y: lines.length > 1 ? y + 50 : y + 74,
      lineHeightPx: 44,
      fontSizePx: 36,
      fontWeight: 700,
      fill: layout.theme.textPrimary,
    }) +
    `</g>`
  );
}

function renderBeforeAfterBody(spec: BeforeAfterChartSpec, layout: FrameLayout): string {
  const hasTakeaway = spec.takeaway !== undefined && spec.takeaway.trim().length > 0;
  const gutter = 68;
  const cardWidth = (layout.contentWidth - gutter) / 2;
  const cardHeight = layout.contentHeight - (hasTakeaway ? 152 : 0);
  const leftX = layout.contentLeft;
  const rightX = layout.contentLeft + cardWidth + gutter;

  return (
    renderComparisonPanel(
      spec.before,
      leftX,
      layout.contentTop,
      cardWidth,
      cardHeight,
      "scarlet",
      "before",
      layout.theme,
    ) +
    renderComparisonPanel(
      spec.after,
      rightX,
      layout.contentTop,
      cardWidth,
      cardHeight,
      "green",
      "after",
      layout.theme,
    ) +
    renderBridgeAndDelta(
      leftX + cardWidth + gutter / 2,
      layout.contentTop,
      cardHeight,
      spec.deltaBadge,
      layout.theme,
    ) +
    renderTakeawayBar(spec.takeaway, layout)
  );
}

export function renderBeforeAfterSvg(spec: BeforeAfterChartSpec): string {
  return renderChartDocument(spec, (layout) => renderBeforeAfterBody(spec, layout));
}
