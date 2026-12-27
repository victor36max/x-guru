import type { ChartThemeMode, ChartTone } from "./types.js";

/**
 * Locked Midnight Transit Enamel tokens from DESIGN.md & .impeccable/design.json.
 */
export const CHART_COLORS = {
  midnightEnamel: "#0b1230",
  midnightRail: "#080e24",
  midnightPanel: "#111b3e",
  midnightBorder: "#24345e",
  midnightGrid: "#1d2b57",
  midnightSubtleText: "#dbe4f5",
  porcelainWhite: "#f8fafc",
  porcelainSurface: "#ffffff",
  porcelainBorder: "#cbd5e1",
  porcelainSubtle: "#eff4ff",
  inkDark: "#0f172a",
  inkMuted: "#475569",
  enamelText: "#f8fafc",
  enamelMuted: "#94a3b8",
  transitCobalt: "#1e5bff",
  transitCobaltHover: "#1548cc",
  transitCobaltDeep: "#103194",
  transitCobaltSoft: "#bfd1ff",
  transitCobaltTint: "#eff4ff",
  signalGreen: "#22b14c",
  signalGreenInk: "#125c28",
  signalGreenLight: "#7ede99",
  signalGreenTint: "#ecfdf1",
  signalAmber: "#ffc20e",
  signalAmberInk: "#b45309",
  signalAmberTint: "#fffbeb",
  signalScarlet: "#e21d2d",
  signalScarletInk: "#b31623",
  signalScarletLight: "#f7838c",
  signalScarletTint: "#fef2f2",
} as const;

/**
 * High-contrast warm editorial paper palette for `field_guide_slide` carousels.
 */
export const EDITORIAL_PAPER_COLORS = {
  paperBg: "#f7f3eb",
  paperCard: "#fffdf9",
  paperRecessed: "#efe9dc",
  inkPrimary: "#111827",
  inkSecondary: "#4b5563",
  vermilionAccent: "#d63624",
  vermilionInk: "#b9291a",
  vermilionTextOnFill: "#fffdf9",
  hairline: "#cfc5b4",
  hairlineSoft: "#e2dacb",
  ruleStrong: "#111827",
} as const;

/**
 * Locked Figtree typography and iOS (>90% mobile) legibility floors for 2000x2000px canvases.
 */
export const CHART_TYPOGRAPHY = {
  fontFamily: "Figtree, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif",
  titleSizePx: 74,
  subtitleSizePx: 36,
  sectionLabelSizePx: 34,
  axisLabelSizePx: 36,
  bodySizePx: 36,
  pinLabelSizePx: 34,
  metricSizePx: 68,
  watermarkSizePx: 34,
  disclaimerSizePx: 28,
} as const;

export const MIN_MOBILE_LABEL_FONT_PX = 32;
export const MIN_FOOTNOTE_FONT_PX = 26;

export interface ChartThemePalette {
  readonly mode: ChartThemeMode;
  readonly canvasBg: string;
  readonly frameBg: string;
  readonly panelBg: string;
  readonly panelAltBg: string;
  readonly recessedBg: string;
  readonly border: string;
  readonly gridLine: string;
  readonly axisLine: string;
  readonly textPrimary: string;
  readonly textSecondary: string;
  readonly watermarkBg: string;
  readonly watermarkBorder: string;
  readonly watermarkText: string;
  readonly accentLine: string;
  readonly highlightRowBg: string;
  readonly highlightBar: string;
}

export interface TonePalette {
  readonly fill: string;
  readonly textOnFill: string;
  readonly surfaceBg: string;
  readonly border: string;
  readonly ink: string;
}

const MIDNIGHT_THEME: ChartThemePalette = {
  mode: "midnight",
  canvasBg: CHART_COLORS.midnightEnamel,
  frameBg: CHART_COLORS.midnightRail,
  panelBg: CHART_COLORS.midnightPanel,
  panelAltBg: CHART_COLORS.midnightRail,
  recessedBg: CHART_COLORS.midnightRail,
  border: CHART_COLORS.midnightBorder,
  gridLine: CHART_COLORS.midnightGrid,
  axisLine: CHART_COLORS.enamelMuted,
  textPrimary: CHART_COLORS.enamelText,
  textSecondary: CHART_COLORS.enamelMuted,
  watermarkBg: CHART_COLORS.midnightPanel,
  watermarkBorder: CHART_COLORS.transitCobalt,
  watermarkText: CHART_COLORS.enamelText,
  accentLine: CHART_COLORS.transitCobalt,
  highlightRowBg: CHART_COLORS.midnightGrid,
  highlightBar: CHART_COLORS.transitCobalt,
};

const PORCELAIN_THEME: ChartThemePalette = {
  mode: "porcelain",
  canvasBg: CHART_COLORS.porcelainWhite,
  frameBg: CHART_COLORS.porcelainSurface,
  panelBg: CHART_COLORS.porcelainSurface,
  panelAltBg: CHART_COLORS.porcelainWhite,
  recessedBg: CHART_COLORS.porcelainWhite,
  border: CHART_COLORS.porcelainBorder,
  gridLine: CHART_COLORS.porcelainBorder,
  axisLine: CHART_COLORS.inkMuted,
  textPrimary: CHART_COLORS.inkDark,
  textSecondary: CHART_COLORS.inkMuted,
  watermarkBg: CHART_COLORS.midnightEnamel,
  watermarkBorder: CHART_COLORS.midnightEnamel,
  watermarkText: CHART_COLORS.enamelText,
  accentLine: CHART_COLORS.transitCobalt,
  highlightRowBg: CHART_COLORS.porcelainSubtle,
  highlightBar: CHART_COLORS.transitCobalt,
};

const MIDNIGHT_TONES: Readonly<Record<ChartTone, TonePalette>> = {
  neutral: {
    fill: CHART_COLORS.midnightBorder,
    textOnFill: CHART_COLORS.enamelText,
    surfaceBg: CHART_COLORS.midnightPanel,
    border: CHART_COLORS.midnightBorder,
    ink: CHART_COLORS.enamelText,
  },
  cobalt: {
    fill: CHART_COLORS.transitCobalt,
    textOnFill: CHART_COLORS.porcelainSurface,
    surfaceBg: CHART_COLORS.midnightGrid,
    border: CHART_COLORS.transitCobalt,
    ink: CHART_COLORS.transitCobaltSoft,
  },
  green: {
    fill: CHART_COLORS.signalGreen,
    textOnFill: CHART_COLORS.midnightRail,
    surfaceBg: CHART_COLORS.midnightPanel,
    border: CHART_COLORS.signalGreen,
    ink: CHART_COLORS.signalGreenLight,
  },
  amber: {
    fill: CHART_COLORS.signalAmber,
    textOnFill: CHART_COLORS.midnightRail,
    surfaceBg: CHART_COLORS.midnightPanel,
    border: CHART_COLORS.signalAmber,
    ink: CHART_COLORS.signalAmber,
  },
  scarlet: {
    fill: CHART_COLORS.signalScarlet,
    textOnFill: CHART_COLORS.porcelainSurface,
    surfaceBg: CHART_COLORS.midnightPanel,
    border: CHART_COLORS.signalScarlet,
    ink: CHART_COLORS.signalScarletLight,
  },
};

const PORCELAIN_TONES: Readonly<Record<ChartTone, TonePalette>> = {
  neutral: {
    fill: CHART_COLORS.inkDark,
    textOnFill: CHART_COLORS.porcelainSurface,
    surfaceBg: CHART_COLORS.porcelainSurface,
    border: CHART_COLORS.porcelainBorder,
    ink: CHART_COLORS.inkDark,
  },
  cobalt: {
    fill: CHART_COLORS.transitCobalt,
    textOnFill: CHART_COLORS.porcelainSurface,
    surfaceBg: CHART_COLORS.transitCobaltTint,
    border: CHART_COLORS.transitCobalt,
    ink: CHART_COLORS.transitCobaltHover,
  },
  green: {
    fill: CHART_COLORS.signalGreen,
    textOnFill: CHART_COLORS.midnightRail,
    surfaceBg: CHART_COLORS.signalGreenTint,
    border: CHART_COLORS.signalGreen,
    ink: CHART_COLORS.signalGreenInk,
  },
  amber: {
    fill: CHART_COLORS.signalAmber,
    textOnFill: CHART_COLORS.midnightRail,
    surfaceBg: CHART_COLORS.signalAmberTint,
    border: CHART_COLORS.signalAmberInk,
    ink: CHART_COLORS.signalAmberInk,
  },
  scarlet: {
    fill: CHART_COLORS.signalScarlet,
    textOnFill: CHART_COLORS.porcelainSurface,
    surfaceBg: CHART_COLORS.signalScarletTint,
    border: CHART_COLORS.signalScarlet,
    ink: CHART_COLORS.signalScarletInk,
  },
};

export function getChartTheme(mode: ChartThemeMode = "midnight"): ChartThemePalette {
  return mode === "porcelain" ? PORCELAIN_THEME : MIDNIGHT_THEME;
}

export function getTonePalette(tone: ChartTone, mode: ChartThemeMode = "midnight"): TonePalette {
  return mode === "porcelain" ? PORCELAIN_TONES[tone] : MIDNIGHT_TONES[tone];
}
