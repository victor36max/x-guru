import { describe, expect, it } from "vitest";
import * as browserEntry from "./browser.js";
import {
  CHART_COLORS,
  CHART_DIMENSION_PX,
  DEFAULT_CHART_DISCLAIMER,
  auditRenderedSvg,
  checkWcagAaContrast,
  getBundledFontPaths,
  getChartTheme,
  getTonePalette,
  normalizeWatermarkHandle,
  readPngDimensions,
  renderChartPng,
  renderChartSvg,
  svgToPng,
  type BeforeAfterChartSpec,
  type ChartSpec,
  type ChartSpecBase,
  type ChartTone,
  type PriceBreakdownChartSpec,
  type QuadrantChartSpec,
  type TableChartSpec,
  type UnfairRankingChartSpec,
} from "./index.js";

const SAMPLE_QUADRANT: QuadrantChartSpec = {
  kind: "quadrant",
  title: "How Cooked Is Your Startup Stack?",
  subtitle: "2x2 Effort vs. Signal Map — find yourself in 1 second",
  watermarkHandle: "xguru_demo",
  disclaimer: "Based on vibes and lived receipts. Not advice.",
  xAxis: { leftLabel: "LOW SIGNAL", rightLabel: "HIGH SIGNAL" },
  yAxis: { topLabel: "EASY TO SHIP", bottomLabel: "PAINFUL TO MAINTAIN" },
  quadrantLabels: {
    topLeft: "Quick Traps",
    topRight: "Unfair Advantage",
    bottomLeft: "Pure Regret",
    bottomRight: "Heavy Machinery",
  },
  points: [
    { id: "sqlite", label: "SQLite WAL", badge: "DB", x: 78, y: 82, tone: "green" },
    { id: "k8s", label: "K8s for 12 users", x: -72, y: -76, debatable: true },
    { id: "excel", label: "Shared spreadsheet", x: -64, y: 65, tone: "neutral" },
    { id: "monorepo", label: "Bun Monorepo", x: 68, y: 74, tone: "cobalt" },
    { id: "legacy", label: "Microservices v1", x: -62, y: -70, tone: "scarlet" },
  ],
};

const SAMPLE_RANKING: UnfairRankingChartSpec = {
  kind: "unfair_ranking",
  title: "Unfair Ranking of Daily X Habits",
  subtitle: "What actually compounds from 100 to 10K followers",
  watermarkHandle: "@xguru_demo",
  includeDefaultDisclaimer: true,
  metricLabel: "LEVERAGE",
  items: [
    {
      rank: 1,
      label: "Write 5 candidate first lines",
      valueLabel: "98/100",
      score: 98,
      note: "Line 4 and 5 are real",
    },
    {
      rank: 2,
      label: "Stay 2 hours after posting",
      valueLabel: "91/100",
      score: 91,
      tone: "green",
    },
    {
      rank: 3,
      label: "Quote <2h climbing threads",
      valueLabel: "84/100",
      score: 84,
      debatable: true,
    },
    {
      rank: 4,
      label: "Obsess over best post time",
      valueLabel: "12/100",
      score: 12,
      tone: "scarlet",
    },
  ],
};

const SAMPLE_BEFORE_AFTER: BeforeAfterChartSpec = {
  kind: "before_after",
  title: "Same Four Lines, Nine Days Apart",
  subtitle: "Attempt #1 is not a verdict — second chances pay",
  watermarkHandle: "@xguru_demo",
  disclaimer: "Real receipts from Batch 1. Not advice.",
  deltaBadge: "+94X VIEWS IN 9 DAYS",
  takeaway: "Never bury a post that passed the 5-Check Gate after one quiet afternoon.",
  before: {
    label: "ATTEMPT #1",
    date: "Nov 29, 2026",
    headline: "1,868 views",
    points: ["Posted late with 2 replies", "Same exact 4-line structure", "Quiet at 48h"],
  },
  after: {
    label: "ATTEMPT #2",
    date: "Dec 8, 2026",
    headline: "176,602 views",
    points: ["967 replies & 2,700 follows", "Zero link in main post", "Pinned to profile"],
  },
};

const SAMPLE_PRICE_BREAKDOWN: PriceBreakdownChartSpec = {
  kind: "price_breakdown",
  title: "Where Your 60-Minute X Sprint Goes",
  subtitle: "Three 20-minute blocks around real engineering work",
  watermarkHandle: "@xguru_demo",
  disclaimer: "Based on vibes... and a kitchen timer. Not advice.",
  totalLabel: "DAILY OPERATING BUDGET",
  totalValue: "60 min",
  unit: "Split 20 / 20 / 20 — morning, lunch, evening",
  items: [
    {
      label: "Answer everyone + 5 replies",
      amount: 20,
      formattedValue: "20 min",
      note: "Ask Why?",
      highlight: true,
    },
    { label: "Write 2 original posts", amount: 15, formattedValue: "15 min", tone: "cobalt" },
    { label: "Read 3 topics & save 2", amount: 10, formattedValue: "10 min", tone: "green" },
    { label: "Quote 1 + log + 3 lines", amount: 15, formattedValue: "15 min", tone: "neutral" },
  ],
};

const SAMPLE_TABLE: TableChartSpec = {
  kind: "table",
  title: "X Plan-Adjusted Reach Baselines",
  subtitle: "Oct 2025 study: 18.8M posts across 71,000 accounts",
  watermarkHandle: "@xguru_demo",
  disclaimer: "Paying buys distribution, not engagement rate. Not advice.",
  summaryNote: "Under-1K creators on Free face a ~100-view median ceiling before Premium.",
  columns: [
    { label: "Account Tier", align: "left", widthRatio: 1.5 },
    { label: "Median Views", align: "right", widthRatio: 1 },
    { label: "Median ER", align: "right", widthRatio: 1 },
    { label: "Reach Lift", align: "center", widthRatio: 1 },
  ],
  rows: [
    { cells: ["Free Account", "< 100", "0.00%", "1x"], tone: "scarlet" },
    { cells: ["Premium ($8/mo)", "~600", "0.49%", "6x+"], highlight: true, tone: "cobalt" },
    { cells: ["Premium+", "> 1,550", "0.53%", "15x+"], tone: "green" },
  ],
};

const ALL_SAMPLE_SPECS: readonly ChartSpec[] = [
  SAMPLE_QUADRANT,
  SAMPLE_RANKING,
  SAMPLE_BEFORE_AFTER,
  SAMPLE_PRICE_BREAKDOWN,
  SAMPLE_TABLE,
];

describe("@x-guru/charts core contract", () => {
  it("locks mobile-legible visual shape export dimension to 2000px", () => {
    const spec: ChartSpecBase = {
      kind: "quadrant",
      title: "Effort vs. Signal",
      watermarkHandle: "@example",
      disclaimer: "Illustrative data",
    };
    expect(CHART_DIMENSION_PX).toBe(2000);
    expect(DEFAULT_CHART_DISCLAIMER).toContain("Not advice");
    expect(spec.watermarkHandle).toBe("@example");
  });

  it("bundles Figtree static TTF fonts for cross-platform deterministic PNG rendering", () => {
    const fonts = getBundledFontPaths();
    expect(fonts).toHaveLength(6);
    expect(fonts.some((fontPath) => fontPath.endsWith("Figtree-Regular.ttf"))).toBe(true);
    expect(fonts.some((fontPath) => fontPath.endsWith("Figtree-Italic.ttf"))).toBe(true);
    expect(fonts.some((fontPath) => fontPath.endsWith("Figtree-SemiBold.ttf"))).toBe(true);
    expect(fonts.some((fontPath) => fontPath.endsWith("Figtree-SemiBoldItalic.ttf"))).toBe(true);
    expect(fonts.some((fontPath) => fontPath.endsWith("Figtree-Bold.ttf"))).toBe(true);
    expect(fonts.some((fontPath) => fontPath.endsWith("Figtree-BoldItalic.ttf"))).toBe(true);
  });
});

describe("@x-guru/charts deterministic 2000x2000 SVG and PNG rendering", () => {
  it("renders all 5 native templates deterministically as 2000x2000 SVGs and PNGs", () => {
    for (const spec of ALL_SAMPLE_SPECS) {
      const svgFirst = renderChartSvg(spec);
      expect(svgFirst).toBe(renderChartSvg(spec));
      const audit = auditRenderedSvg(svgFirst, {
        expectedWatermark: "@xguru_demo",
        requireDisclaimer: true,
      });
      expect(audit.ok).toBe(true);
      expect(audit.width).toBe(2000);
      expect(audit.height).toBe(2000);

      const pngFirst = renderChartPng(spec);
      const pngSecond = renderChartPng(spec);
      expect(pngFirst.width).toBe(2000);
      expect(pngFirst.height).toBe(2000);
      expect(pngFirst.png.byteLength).toBeGreaterThan(10_000);
      expect(Buffer.compare(Buffer.from(pngFirst.png), Buffer.from(pngSecond.png))).toBe(0);
    }
  }, 20_000);

  it("supports porcelain theme, top-left watermark, slide indicators, and XML escaping", () => {
    const porcelainSpec: QuadrantChartSpec = {
      ...SAMPLE_QUADRANT,
      title: "R&D <Speed> vs \"Safety\" & 'Craft'",
      watermarkHandle: "@@demo_creator",
      watermarkPosition: "top-left",
      theme: "porcelain",
      slideIndicator: { current: 2, total: 4 },
      disclaimer: undefined,
    };

    const svg = renderChartSvg(porcelainSpec);
    expect(svg).toContain("@demo_creator");
    expect(svg).toContain("SLIDE 02 / 04");
    expect(svg).toContain("&lt;Speed&gt;");
    expect(svg).toContain(CHART_COLORS.porcelainWhite);
    expect(svg).not.toContain('data-role="disclaimer"');
    expect(readPngDimensions(svgToPng(svg))).toEqual({ width: 2000, height: 2000 });
  });
});

describe("@x-guru/charts WCAG AA contrast and browser entry", () => {
  it("enforces WCAG AA (>= 4.5:1) on every Midnight and Porcelain token pair", () => {
    const tones: readonly ChartTone[] = ["neutral", "cobalt", "green", "amber", "scarlet"];
    expect(getTonePalette("amber", "porcelain").ink).toBe(CHART_COLORS.signalAmberInk);
    for (const mode of ["midnight", "porcelain"] as const) {
      const theme = getChartTheme(mode);
      expect(checkWcagAaContrast(theme.textPrimary, theme.canvasBg).passes).toBe(true);
      expect(checkWcagAaContrast(theme.textSecondary, theme.panelBg).passes).toBe(true);
      expect(checkWcagAaContrast(theme.watermarkText, theme.watermarkBg).passes).toBe(true);
      for (const tone of tones) {
        const palette = getTonePalette(tone, mode);
        expect(checkWcagAaContrast(palette.textOnFill, palette.fill).passes).toBe(true);
        expect(checkWcagAaContrast(palette.ink, palette.surfaceBg).passes).toBe(true);
        expect(checkWcagAaContrast(palette.ink, theme.panelBg).passes).toBe(true);
      }
    }
  });

  it("normalizes blank watermarks and keeps browser entry free of resvg", () => {
    expect(normalizeWatermarkHandle("")).toBe("@handle");
    expect(normalizeWatermarkHandle("@@@")).toBe("@handle");
    expect(normalizeWatermarkHandle("  alice ")).toBe("@alice");

    expect(browserEntry.getBundledFontPaths()).toEqual([]);
    expect(browserEntry.renderChartSvg(SAMPLE_TABLE)).toContain("<svg");
    expect(() => browserEntry.svgToPng()).toThrow(/Node or Bun runtime/u);
    expect(() => browserEntry.renderChartPng()).toThrow(/Node or Bun runtime/u);
  });
});
