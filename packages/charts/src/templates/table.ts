import { renderChartDocument, type FrameLayout } from "../frame.js";
import { clamp, fmt, renderMultilineText, wrapText } from "../text-utils.js";
import {
  CHART_COLORS,
  CHART_TYPOGRAPHY,
  getTonePalette,
  type ChartThemePalette,
} from "../tokens.js";
import type { TableChartSpec, TableColumn, TableColumnAlign, TableRow } from "../types.js";

function computeColumnWidths(
  columns: readonly TableColumn[],
  totalWidth: number,
): readonly number[] {
  if (columns.length === 0) {
    return [];
  }
  const hasExplicitRatios = columns.some(
    (col) => col.widthRatio !== undefined && Number.isFinite(col.widthRatio) && col.widthRatio > 0,
  );
  const rawWeights = columns.map((col, idx) => {
    if (hasExplicitRatios) {
      return col.widthRatio !== undefined && Number.isFinite(col.widthRatio) && col.widthRatio > 0
        ? col.widthRatio
        : 1;
    }
    return idx === 0 && columns.length > 2 ? 1.45 : 1;
  });
  const sum = rawWeights.reduce((acc, weight) => acc + weight, 0);
  return rawWeights.map((weight) => (weight / sum) * totalWidth);
}

function getAnchorForAlign(align: TableColumnAlign): "start" | "middle" | "end" {
  if (align === "center") {
    return "middle";
  }
  return align === "right" ? "end" : "start";
}

function resolveAlignedTextX(
  align: TableColumnAlign,
  colX: number,
  colW: number,
  padX: number,
  extraLeftOffset = 0,
): number {
  if (align === "center") {
    return colX + colW / 2;
  }
  return align === "right" ? colX + colW - padX : colX + padX + extraLeftOffset;
}

function resolveRowBackground(
  isHighlight: boolean,
  rowIdx: number,
  theme: ChartThemePalette,
): string {
  if (isHighlight) {
    return theme.highlightRowBg;
  }
  return rowIdx % 2 === 1 ? theme.panelAltBg : theme.panelBg;
}

function renderTableHeader(
  columns: readonly TableColumn[],
  colWidths: readonly number[],
  contentLeft: number,
  contentWidth: number,
  tableTop: number,
  headerHeight: number,
  mode: ChartThemePalette["mode"],
): string {
  const headerBg = mode === "midnight" ? CHART_COLORS.midnightRail : CHART_COLORS.midnightEnamel;
  let colX = contentLeft;
  const cells = columns.map((col, colIdx) => {
    const colW = colWidths[colIdx] ?? contentWidth / columns.length;
    const align = col.align ?? (colIdx === 0 ? "left" : "right");
    const wrapped = wrapText(col.label.trim().toUpperCase(), colW - 56, 32, 2);
    const svg = renderMultilineText({
      lines: wrapped,
      x: resolveAlignedTextX(align, colX, colW, 28),
      y: wrapped.length > 1 ? tableTop + 46 : tableTop + 64,
      lineHeightPx: 36,
      fontSizePx: 32,
      fontWeight: 700,
      fill: CHART_COLORS.enamelText,
      anchor: getAnchorForAlign(align),
      letterSpacing: "0.04em",
    });
    colX += colW;
    return svg;
  });

  return (
    `<rect x="${fmt(contentLeft + 2)}" y="${fmt(tableTop + 2)}" width="${fmt(contentWidth - 4)}" height="${String(headerHeight - 2)}" rx="18" fill="${headerBg}"/>` +
    `<rect x="${fmt(contentLeft + 2)}" y="${fmt(tableTop + headerHeight - 20)}" width="${fmt(contentWidth - 4)}" height="20" fill="${headerBg}"/>` +
    cells.join("")
  );
}

function renderTableRowCells(
  row: TableRow,
  isHighlight: boolean,
  rowY: number,
  rowHeight: number,
  columns: readonly TableColumn[],
  colWidths: readonly number[],
  layout: FrameLayout,
  highlightInk: string,
): string {
  const { theme, contentLeft, contentWidth } = layout;
  let cellX = contentLeft;
  return columns
    .map((col, colIdx) => {
      const colW = colWidths[colIdx] ?? contentWidth / columns.length;
      const align = col.align ?? (colIdx === 0 ? "left" : "right");
      const fontSize = rowHeight >= 145 ? 36 : 34;
      const wrapped = wrapText(row.cells[colIdx] ?? "", Math.max(80, colW - 56), fontSize, 2);
      const divider =
        colIdx > 0
          ? `<line x1="${fmt(cellX)}" y1="${fmt(rowY)}" x2="${fmt(cellX)}" y2="${fmt(rowY + rowHeight)}" stroke="${theme.gridLine}" stroke-width="1.5"/>`
          : "";
      const text = renderMultilineText({
        lines: wrapped,
        x: resolveAlignedTextX(align, cellX, colW, 28, isHighlight && colIdx === 0 ? 12 : 0),
        y:
          wrapped.length > 1
            ? rowY + Math.round(rowHeight / 2) - 8
            : rowY + Math.round(rowHeight / 2) + 12,
        lineHeightPx: 42,
        fontSizePx: fontSize,
        fontWeight: colIdx === 0 || isHighlight ? 700 : 600,
        fill: isHighlight && colIdx === columns.length - 1 ? highlightInk : theme.textPrimary,
        anchor: getAnchorForAlign(align),
        tabularNums: true,
      });
      cellX += colW;
      return `${text}${divider}`;
    })
    .join("");
}

function renderTableRow(
  row: TableRow,
  rowIdx: number,
  isLast: boolean,
  rowY: number,
  rowHeight: number,
  columns: readonly TableColumn[],
  colWidths: readonly number[],
  layout: FrameLayout,
): string {
  const { theme, contentLeft, contentWidth } = layout;
  const isHighlight = row.highlight === true;
  const tonePalette = getTonePalette(row.tone ?? "cobalt", theme.mode);
  const rowBg = resolveRowBackground(isHighlight, rowIdx, theme);
  const cellsSvg = renderTableRowCells(
    row,
    isHighlight,
    rowY,
    rowHeight,
    columns,
    colWidths,
    layout,
    tonePalette.ink,
  );
  const lastSquareTop = isLast
    ? `<rect x="${fmt(contentLeft + 2)}" y="${fmt(rowY)}" width="${fmt(contentWidth - 4)}" height="20" fill="${rowBg}"/>`
    : "";
  const highlightBar = isHighlight
    ? `<rect x="${fmt(contentLeft + 2)}" y="${fmt(rowY + 2)}" width="12" height="${fmt(rowHeight - 4)}" fill="${tonePalette.fill}"/>`
    : "";

  return (
    `<g data-role="table-row" data-highlight="${isHighlight ? "true" : "false"}">` +
    `<rect x="${fmt(contentLeft + 2)}" y="${fmt(rowY)}" width="${fmt(contentWidth - 4)}" height="${fmt(isLast ? rowHeight - 2 : rowHeight)}" rx="${isLast ? "16" : "0"}" fill="${rowBg}"/>` +
    `${lastSquareTop}<line x1="${fmt(contentLeft + 2)}" y1="${fmt(rowY)}" x2="${fmt(contentLeft + contentWidth - 2)}" y2="${fmt(rowY)}" stroke="${theme.border}" stroke-width="2"/>` +
    `${highlightBar}${cellsSvg}</g>`
  );
}

function renderSummaryNote(
  summaryNote: string | undefined,
  y: number,
  layout: FrameLayout,
): string {
  if (summaryNote === undefined || summaryNote.trim().length === 0) {
    return "";
  }
  const lines = wrapText(summaryNote, layout.contentWidth - 76, 36, 2);
  return (
    `<g data-role="table-summary">` +
    `<rect x="${fmt(layout.contentLeft)}" y="${fmt(y)}" width="${fmt(layout.contentWidth)}" height="116" rx="16" fill="${layout.theme.panelBg}" stroke="${layout.theme.border}" stroke-width="3"/>` +
    `<rect x="${fmt(layout.contentLeft)}" y="${fmt(y)}" width="12" height="116" rx="6" fill="${CHART_COLORS.transitCobalt}"/>` +
    renderMultilineText({
      lines,
      x: layout.contentLeft + 38,
      y: lines.length > 1 ? y + 46 : y + 70,
      lineHeightPx: 44,
      fontSizePx: 36,
      fontWeight: 700,
      fill: layout.theme.textPrimary,
    }) +
    `</g>`
  );
}

function renderTableBody(spec: TableChartSpec, layout: FrameLayout): string {
  const { theme, contentLeft, contentWidth, contentTop, contentBottom, contentHeight } = layout;
  const columns = spec.columns.slice(0, 5);
  const rows = spec.rows.slice(0, 8);
  if (columns.length === 0) {
    return `<rect x="${fmt(contentLeft)}" y="${fmt(contentTop)}" width="${fmt(contentWidth)}" height="180" rx="18" fill="${theme.panelBg}" stroke="${theme.border}" stroke-width="3"/><text x="${fmt(contentLeft + contentWidth / 2)}" y="${fmt(contentTop + 102)}" fill="${theme.textSecondary}" font-family="${CHART_TYPOGRAPHY.fontFamily}" font-size="36" font-weight="600" text-anchor="middle">Add table columns to render comparison table</text>`;
  }

  const headerHeight = 104;
  const summaryReserve =
    spec.summaryNote !== undefined && spec.summaryNote.trim().length > 0 ? 152 : 0;
  const rowHeight = clamp(
    Math.floor((contentHeight - summaryReserve - headerHeight) / Math.max(rows.length, 1)),
    116,
    230,
  );
  const tableHeight = Math.max(headerHeight + rowHeight * rows.length, headerHeight + 120);
  const colWidths = computeColumnWidths(columns, contentWidth);
  const summaryY = Math.min(contentTop + tableHeight + 36, contentBottom - 116);
  const outer = `<rect x="${fmt(contentLeft)}" y="${fmt(contentTop)}" width="${fmt(contentWidth)}" height="${fmt(tableHeight)}" rx="20" fill="${theme.panelBg}" stroke="${theme.border}" stroke-width="3"/>`;
  const header = renderTableHeader(
    columns,
    colWidths,
    contentLeft,
    contentWidth,
    contentTop,
    headerHeight,
    theme.mode,
  );
  const bodyRows = rows
    .map((row, idx) =>
      renderTableRow(
        row,
        idx,
        idx === rows.length - 1,
        contentTop + headerHeight + idx * rowHeight,
        rowHeight,
        columns,
        colWidths,
        layout,
      ),
    )
    .join("");
  return `${outer}${header}${bodyRows}${renderSummaryNote(spec.summaryNote, summaryY, layout)}`;
}

export function renderTableSvg(spec: TableChartSpec): string {
  return renderChartDocument(spec, (layout) => renderTableBody(spec, layout));
}
