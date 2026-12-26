import { renderChartDocument, type FrameLayout } from "../frame.js";
import {
  clamp,
  escapeXml,
  estimateTextWidthPx,
  fmt,
  renderMultilineText,
  wrapText,
} from "../text-utils.js";
import {
  CHART_COLORS,
  CHART_TYPOGRAPHY,
  getTonePalette,
  type ChartThemePalette,
} from "../tokens.js";
import type { ChartTone, QuadrantChartSpec, QuadrantPoint, QuadrantZoneLabels } from "../types.js";
import {
  chooseLabelPosition,
  mapQuadrantPoints,
  type MappedPoint,
  type PlacedBox,
  type PlotBounds,
} from "./quadrant-layout.js";

interface PointLayers {
  readonly line: string;
  readonly pin: string;
  readonly pill: string;
}

function resolvePointTone(point: QuadrantPoint): ChartTone {
  if (point.tone !== undefined) {
    return point.tone;
  }
  return point.debatable === true ? "amber" : "cobalt";
}

function renderPlotGridAndAxes(bounds: PlotBounds, theme: ChartThemePalette): string {
  const { left, right, top, bottom, width, height, centerX, centerY } = bounds;
  const gridLines = [0.25, 0.75]
    .map((frac) => {
      const gx = left + width * frac;
      const gy = top + height * frac;
      return (
        `<line x1="${fmt(gx)}" y1="${fmt(top + 16)}" x2="${fmt(gx)}" y2="${fmt(bottom - 16)}" stroke="${theme.gridLine}" stroke-width="2" stroke-dasharray="10 10"/>` +
        `<line x1="${fmt(left + 16)}" y1="${fmt(gy)}" x2="${fmt(right - 16)}" y2="${fmt(gy)}" stroke="${theme.gridLine}" stroke-width="2" stroke-dasharray="10 10"/>`
      );
    })
    .join("");

  return (
    `<rect x="${fmt(left)}" y="${fmt(top)}" width="${fmt(width)}" height="${fmt(height)}" rx="20" fill="${theme.panelBg}" stroke="${theme.border}" stroke-width="3"/>` +
    gridLines +
    `<line x1="${fmt(centerX)}" y1="${fmt(top + 14)}" x2="${fmt(centerX)}" y2="${fmt(bottom - 14)}" stroke="${theme.axisLine}" stroke-width="4"/>` +
    `<line x1="${fmt(left + 14)}" y1="${fmt(centerY)}" x2="${fmt(right - 14)}" y2="${fmt(centerY)}" stroke="${theme.axisLine}" stroke-width="4"/>` +
    `<polygon points="${fmt(centerX)},${fmt(top + 4)} ${fmt(centerX - 11)},${fmt(top + 24)} ${fmt(centerX + 11)},${fmt(top + 24)}" fill="${theme.axisLine}"/>` +
    `<polygon points="${fmt(centerX)},${fmt(bottom - 4)} ${fmt(centerX - 11)},${fmt(bottom - 24)} ${fmt(centerX + 11)},${fmt(bottom - 24)}" fill="${theme.axisLine}"/>` +
    `<polygon points="${fmt(left + 4)},${fmt(centerY)} ${fmt(left + 24)},${fmt(centerY - 11)} ${fmt(left + 24)},${fmt(centerY + 11)}" fill="${theme.axisLine}"/>` +
    `<polygon points="${fmt(right - 4)},${fmt(centerY)} ${fmt(right - 24)},${fmt(centerY - 11)} ${fmt(right - 24)},${fmt(centerY + 11)}" fill="${theme.axisLine}"/>`
  );
}

function renderZoneLabels(
  zones: QuadrantZoneLabels | undefined,
  bounds: PlotBounds,
  theme: ChartThemePalette,
): string {
  if (zones === undefined) {
    return "";
  }
  const entries = [
    { text: zones.topLeft, x: bounds.left + 28, y: bounds.top + 50, anchor: "start" },
    { text: zones.topRight, x: bounds.right - 28, y: bounds.top + 50, anchor: "end" },
    { text: zones.bottomLeft, x: bounds.left + 28, y: bounds.bottom - 26, anchor: "start" },
    { text: zones.bottomRight, x: bounds.right - 28, y: bounds.bottom - 26, anchor: "end" },
  ] as const;
  return entries
    .filter((entry) => entry.text !== undefined && entry.text.trim().length > 0)
    .map((entry) => {
      const label = (entry.text ?? "").trim().toUpperCase();
      return `<text x="${fmt(entry.x)}" y="${fmt(entry.y)}" fill="${theme.textSecondary}" font-family="${CHART_TYPOGRAPHY.fontFamily}" font-size="32" font-weight="700" text-anchor="${entry.anchor}" letter-spacing="0.04em">${escapeXml(label)}</text>`;
    })
    .join("");
}

function renderVerticalAxisPill(
  text: string,
  centerX: number,
  y: number,
  contentWidth: number,
  theme: ChartThemePalette,
): string {
  const clean = text.trim();
  const pillW = clamp(
    Math.ceil(estimateTextWidthPx(clean, CHART_TYPOGRAPHY.axisLabelSizePx) + 56),
    220,
    Math.min(contentWidth * 0.72, 760),
  );
  const display = wrapText(clean, pillW - 36, CHART_TYPOGRAPHY.axisLabelSizePx, 1)[0] ?? clean;
  return (
    `<g data-role="axis-label">` +
    `<rect x="${fmt(centerX - pillW / 2)}" y="${fmt(y)}" width="${fmt(pillW)}" height="56" rx="28" fill="${theme.panelBg}" stroke="${theme.border}" stroke-width="3"/>` +
    `<text x="${fmt(centerX)}" y="${fmt(y + 40)}" fill="${theme.textPrimary}" font-family="${CHART_TYPOGRAPHY.fontFamily}" font-size="${String(CHART_TYPOGRAPHY.axisLabelSizePx)}" font-weight="700" text-anchor="middle">${escapeXml(display)}</text>` +
    `</g>`
  );
}

function renderHorizontalAxisPill(
  text: string,
  align: "left" | "right",
  bounds: PlotBounds,
  theme: ChartThemePalette,
): string {
  const clean = text.trim();
  const pillW = clamp(Math.ceil(estimateTextWidthPx(clean, 32) + 44), 180, 420);
  const pillX = align === "left" ? bounds.left + 18 : bounds.right - 18 - pillW;
  const pillY = bounds.centerY - 62;
  const display = wrapText(clean, pillW - 28, 32, 1)[0] ?? clean;
  return (
    `<g data-role="axis-label">` +
    `<rect x="${fmt(pillX)}" y="${fmt(pillY)}" width="${fmt(pillW)}" height="50" rx="12" fill="${theme.recessedBg}" stroke="${theme.border}" stroke-width="2"/>` +
    `<text x="${fmt(pillX + pillW / 2)}" y="${fmt(pillY + 35)}" fill="${theme.textPrimary}" font-family="${CHART_TYPOGRAPHY.fontFamily}" font-size="32" font-weight="700" text-anchor="middle">${escapeXml(display)}</text>` +
    `</g>`
  );
}

function renderPointLayers(
  mapped: MappedPoint,
  bounds: PlotBounds,
  theme: ChartThemePalette,
  placedBoxes: PlacedBox[],
): PointLayers {
  const { point, px, py } = mapped;
  const isDebatable = point.debatable === true;
  const tonePalette = getTonePalette(resolvePointTone(point), theme.mode);
  const rawLabel =
    point.badge !== undefined && point.badge.trim().length > 0
      ? `${point.badge.trim()} ${point.label.trim()}`
      : point.label.trim();
  const labelLines = wrapText(rawLabel, 300, CHART_TYPOGRAPHY.pinLabelSizePx, 2);
  const maxLineW = labelLines.reduce(
    (maxW, line) => Math.max(maxW, estimateTextWidthPx(line, CHART_TYPOGRAPHY.pinLabelSizePx)),
    0,
  );
  const pillW = clamp(Math.ceil(maxLineW + 38 + (isDebatable ? 44 : 0)), 116, 360);
  const pillH = labelLines.length > 1 ? 86 : 52;
  const { boxX, boxY } = chooseLabelPosition(mapped, pillW, pillH, bounds, placedBoxes);
  const connectorY = boxY + pillH / 2 < py ? boxY + pillH : boxY;
  const pinFill = isDebatable ? CHART_COLORS.signalAmber : tonePalette.fill;
  const pinStroke =
    theme.mode === "midnight" ? CHART_COLORS.porcelainSurface : CHART_COLORS.midnightEnamel;
  const pillBorder = isDebatable ? CHART_COLORS.signalAmber : tonePalette.border;
  const pillBg =
    theme.mode === "midnight" ? CHART_COLORS.midnightRail : CHART_COLORS.porcelainSurface;
  const halo = isDebatable
    ? `<circle cx="${fmt(px)}" cy="${fmt(py)}" r="28" fill="none" stroke="${CHART_COLORS.signalAmber}" stroke-width="4" stroke-dasharray="8 6"/>`
    : "";
  const badge = isDebatable
    ? `<rect x="${fmt(boxX + 14)}" y="${fmt(boxY + (pillH - 32) / 2)}" width="32" height="32" rx="8" fill="${CHART_COLORS.signalAmber}"/><text x="${fmt(boxX + 30)}" y="${fmt(boxY + (pillH - 32) / 2 + 25)}" fill="${CHART_COLORS.midnightRail}" font-family="${CHART_TYPOGRAPHY.fontFamily}" font-size="28" font-weight="700" text-anchor="middle">!</text>`
    : "";
  const labelSvg = renderMultilineText({
    lines: labelLines,
    x: isDebatable ? boxX + 58 : boxX + pillW / 2,
    y: labelLines.length > 1 ? boxY + 37 : boxY + 38,
    lineHeightPx: 38,
    fontSizePx: CHART_TYPOGRAPHY.pinLabelSizePx,
    fontWeight: 700,
    fill: theme.textPrimary,
    anchor: isDebatable ? "start" : "middle",
  });
  return {
    line: `<line x1="${fmt(px)}" y1="${fmt(py)}" x2="${fmt(clamp(px, boxX + 16, boxX + pillW - 16))}" y2="${fmt(connectorY)}" stroke="${pillBorder}" stroke-width="2.5"/>`,
    pin: `${halo}<circle cx="${fmt(px)}" cy="${fmt(py)}" r="15" fill="${pinFill}" stroke="${pinStroke}" stroke-width="4"/>`,
    pill: `<g data-role="quadrant-point" data-point-id="${escapeXml(point.id)}" data-debatable="${isDebatable ? "true" : "false"}"><rect x="${fmt(boxX)}" y="${fmt(boxY)}" width="${fmt(pillW)}" height="${fmt(pillH)}" rx="12" fill="${pillBg}" stroke="${pillBorder}" stroke-width="${isDebatable ? "3.5" : "2.5"}"/>${badge}${labelSvg}</g>`,
  };
}

function renderDebatableLegend(
  left: number,
  contentBottom: number,
  theme: ChartThemePalette,
): string {
  const legendY = contentBottom - 46;
  return `<g data-role="debatable-legend"><rect x="${fmt(left)}" y="${fmt(legendY - 2)}" width="34" height="34" rx="8" fill="${CHART_COLORS.signalAmber}"/><text x="${fmt(left + 17)}" y="${fmt(legendY + 25)}" fill="${CHART_COLORS.midnightRail}" font-family="${CHART_TYPOGRAPHY.fontFamily}" font-size="28" font-weight="700" text-anchor="middle">!</text><text x="${fmt(left + 50)}" y="${fmt(legendY + 26)}" fill="${theme.textSecondary}" font-family="${CHART_TYPOGRAPHY.fontFamily}" font-size="32" font-weight="600" text-anchor="start">Debatable placement — tell me which pin is wrong</text></g>`;
}

function renderQuadrantBody(spec: QuadrantChartSpec, layout: FrameLayout): string {
  const { theme, contentLeft, contentRight, contentWidth, contentTop, contentBottom } = layout;
  const hasDebatable = spec.points.some((point) => point.debatable === true);
  const top = contentTop + 78;
  const bottom = contentBottom - 78 - (hasDebatable ? 68 : 0);
  const left = contentLeft + 24;
  const right = contentRight - 24;
  const bounds: PlotBounds = {
    left,
    right,
    top,
    bottom,
    width: right - left,
    height: bottom - top,
    centerX: left + (right - left) / 2,
    centerY: top + (bottom - top) / 2,
  };
  const { mapped, initialBoxes } = mapQuadrantPoints(spec.points, bounds);
  const layers = mapped.map((entry) => renderPointLayers(entry, bounds, theme, initialBoxes));

  return (
    renderPlotGridAndAxes(bounds, theme) +
    renderZoneLabels(spec.quadrantLabels, bounds, theme) +
    renderVerticalAxisPill(spec.yAxis.topLabel, bounds.centerX, contentTop, contentWidth, theme) +
    renderVerticalAxisPill(
      spec.yAxis.bottomLabel,
      bounds.centerX,
      bounds.bottom + 20,
      contentWidth,
      theme,
    ) +
    renderHorizontalAxisPill(spec.xAxis.leftLabel, "left", bounds, theme) +
    renderHorizontalAxisPill(spec.xAxis.rightLabel, "right", bounds, theme) +
    layers.map((layer) => layer.line).join("") +
    layers.map((layer) => layer.pin).join("") +
    layers.map((layer) => layer.pill).join("") +
    (hasDebatable ? renderDebatableLegend(bounds.left, contentBottom, theme) : "")
  );
}

export function renderQuadrantSvg(spec: QuadrantChartSpec): string {
  return renderChartDocument(spec, (layout) => renderQuadrantBody(spec, layout));
}
