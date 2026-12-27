import { CHART_TYPOGRAPHY } from "./tokens.js";
import { DEFAULT_CHART_DISCLAIMER, type ChartSpecBase } from "./types.js";

export function fmt(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return Object.is(rounded, -0) ? "0" : String(rounded);
}

export function clamp(value: number, min: number, max: number): number {
  if (value < min) {
    return min;
  }
  if (value > max) {
    return max;
  }
  return value;
}

export function escapeXml(raw: string): string {
  return raw
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function unescapeXml(raw: string): string {
  return raw
    .replaceAll("&#39;", "'")
    .replaceAll("&quot;", '"')
    .replaceAll("&gt;", ">")
    .replaceAll("&lt;", "<")
    .replaceAll("&amp;", "&");
}

export function normalizeWatermarkHandle(handle: string): string {
  const trimmed = handle.trim();
  if (trimmed.length === 0) {
    return "@handle";
  }
  const withoutLeadingAts = trimmed.replace(/^@+/u, "");
  return withoutLeadingAts.length > 0 ? `@${withoutLeadingAts}` : "@handle";
}

export function resolveDisclaimer(spec: ChartSpecBase): string | undefined {
  if (spec.disclaimer !== undefined) {
    const trimmed = spec.disclaimer.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }
  return spec.includeDefaultDisclaimer === true ? DEFAULT_CHART_DISCLAIMER : undefined;
}

function estimateCharWeight(ch: string): number {
  if (ch === " " || ch === "." || ch === "," || ch === ":" || ch === ";" || ch === "!") {
    return 0.34;
  }
  if (ch === "i" || ch === "l" || ch === "I" || ch === "1" || ch === "'" || ch === "|") {
    return 0.36;
  }
  if (ch === "W" || ch === "M" || ch === "@" || ch === "%" || ch === "m" || ch === "w") {
    return 0.88;
  }
  if (ch >= "A" && ch <= "Z") {
    return 0.68;
  }
  return 0.56;
}

export function estimateTextWidthPx(text: string, fontSizePx: number): number {
  let units = 0;
  for (const ch of text) {
    units += estimateCharWeight(ch);
  }
  return units * fontSizePx;
}

export function truncateLineToWidth(line: string, maxWidthPx: number, fontSizePx: number): string {
  const ellipsis = "...";
  const ellipsisWidth = estimateTextWidthPx(ellipsis, fontSizePx);
  if (estimateTextWidthPx(line, fontSizePx) <= maxWidthPx) {
    return line;
  }
  let result = "";
  let width = 0;
  for (const ch of line) {
    const nextWidth = width + estimateCharWeight(ch) * fontSizePx;
    if (nextWidth + ellipsisWidth > maxWidthPx) {
      break;
    }
    result += ch;
    width = nextWidth;
  }
  return `${result.trimEnd()}${ellipsis}`;
}

function appendFinalLine(
  lines: string[],
  trailing: string,
  maxWidthPx: number,
  fontSizePx: number,
  maxLines: number,
): readonly string[] {
  if (trailing.length === 0) {
    return lines.slice(0, maxLines);
  }
  if (lines.length >= maxLines) {
    const lastIndex = maxLines - 1;
    const lastLine = lines[lastIndex] ?? "";
    lines[lastIndex] = truncateLineToWidth(`${lastLine} ${trailing}`, maxWidthPx, fontSizePx);
    return lines.slice(0, maxLines);
  }
  lines.push(truncateLineToWidth(trailing, maxWidthPx, fontSizePx));
  return lines.slice(0, maxLines);
}

export function wrapText(
  text: string,
  maxWidthPx: number,
  fontSizePx: number,
  maxLines: number,
): readonly string[] {
  const normalized = text.trim().replaceAll(/\s+/gu, " ");
  if (normalized.length === 0 || maxLines <= 0) {
    return [];
  }

  const words = normalized.split(" ");
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current.length === 0 ? word : `${current} ${word}`;
    if (estimateTextWidthPx(candidate, fontSizePx) <= maxWidthPx) {
      current = candidate;
      continue;
    }
    if (current.length > 0) {
      lines.push(current);
      if (lines.length === maxLines) {
        return appendFinalLine(lines, word, maxWidthPx, fontSizePx, maxLines);
      }
      current = word;
    } else {
      lines.push(truncateLineToWidth(word, maxWidthPx, fontSizePx));
      if (lines.length === maxLines) {
        return lines;
      }
      current = "";
    }
  }

  return appendFinalLine(lines, current, maxWidthPx, fontSizePx, maxLines);
}

export interface MultilineTextOptions {
  readonly lines: readonly string[];
  readonly x: number;
  readonly y: number;
  readonly lineHeightPx: number;
  readonly fontSizePx: number;
  readonly fontWeight: 400 | 600 | 700;
  readonly fontStyle?: "normal" | "italic";
  readonly fill: string;
  readonly anchor?: "start" | "middle" | "end";
  readonly letterSpacing?: string;
  readonly tabularNums?: boolean;
  readonly dataRole?: string;
}

export function renderMultilineText(options: MultilineTextOptions): string {
  if (options.lines.length === 0) {
    return "";
  }
  const anchor = options.anchor ?? "start";
  const attrs = [
    `x="${fmt(options.x)}"`,
    `y="${fmt(options.y)}"`,
    `fill="${options.fill}"`,
    `font-family="${CHART_TYPOGRAPHY.fontFamily}"`,
    `font-size="${fmt(options.fontSizePx)}"`,
    `font-weight="${String(options.fontWeight)}"`,
    `text-anchor="${anchor}"`,
  ];
  if (options.fontStyle === "italic") {
    attrs.push(`font-style="italic"`);
  }
  if (options.letterSpacing !== undefined) {
    attrs.push(`letter-spacing="${options.letterSpacing}"`);
  }
  if (options.tabularNums === true) {
    attrs.push(`font-variant-numeric="tabular-nums"`);
  }
  if (options.dataRole !== undefined) {
    attrs.push(`data-role="${escapeXml(options.dataRole)}"`);
  }
  if (options.lines.length === 1) {
    return `<text ${attrs.join(" ")}>${escapeXml(options.lines[0] ?? "")}</text>`;
  }
  const tspans = options.lines.map((line, idx) => {
    const dy = idx === 0 ? "0" : fmt(options.lineHeightPx);
    return `<tspan x="${fmt(options.x)}" dy="${dy}">${escapeXml(line)}</tspan>`;
  });
  return `<text ${attrs.join(" ")}>${tspans.join("")}</text>`;
}
