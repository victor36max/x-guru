import { describe, expect, it } from "vitest";
import {
  getBundledFontPaths,
  renderChartSvg,
  svgToPng,
  type FieldGuideSlideChartSpec,
} from "./index.js";

interface TextElementBounds {
  readonly topY: number;
  readonly bottomY: number;
  readonly lineCount: number;
}

const WORST_CASE_COVER: FieldGuideSlideChartSpec = {
  kind: "field_guide_slide",
  variant: "cover",
  aspectRatio: "1:1",
  eyebrow: "X-GURU / FIELD GUIDE",
  editionTag: "DEC 2026 EDITION",
  title:
    "How Independent Builders Turn Tiny Accounts Into High-Trust Distribution Engines Every Single Week",
  accentPhrase: "without engagement pods, bait threads, or cold reply spam across timelines",
  subtitle:
    "A complete 60-minute operating playbook for writing sharper hooks, clearing the 2-hour audition window, and compounding bookmarks",
  watermarkHandle: "@xguru_demo",
  slideNumber: 1,
  totalSlides: 5,
  pipelineSteps: [
    { label: "Write 2 Posts", detail: "Pass 5-Check Gate", highlight: true },
    { label: "Stay 2 Hours", detail: "Answer early replies" },
  ],
  summaryParagraphs: ["Publish original posts before opening notifications."],
  tocHeading: "INSIDE",
  tocItems: [{ number: "01", label: "Posts before replies" }],
};

const WORST_CASE_RULE: FieldGuideSlideChartSpec = {
  kind: "field_guide_slide",
  variant: "rule",
  aspectRatio: "1:1",
  eyebrow: "X-GURU / FIELD GUIDE",
  title: "Write Your Original Posts Before Opening Your Notifications",
  accentPhrase: "never spend prime writing energy on cold replies",
  watermarkHandle: "@xguru_demo",
  slideNumber: 2,
  totalSlides: 5,
  ruleNumber: "01",
  problemQuote:
    '"I spent two full hours replying under giant accounts every morning for a month and my profile still averaged 80 views per post."',
  visual: {
    kind: "bars",
    caption: "Relative distribution weight",
    bars: [{ label: "Original (<2h)", valueLabel: "100%", score: 100, accent: true }],
  },
  mistakeBody: "Opening X straight into notifications drains your sharpest writing energy.",
  dataRows: [{ label: "Mutual reply", value: "20 pts (4x)", highlight: true }],
  fixThesis: "Ship your original post first.",
  fixSteps: [{ title: "Draft 5 hooks", detail: "Pick #4 or #5." }],
};

function parseTextBoundsByRole(svg: string, role: string): TextElementBounds {
  const regex = new RegExp(`<text\\b([^>]*\\bdata-role="${role}"[^>]*)>([\\s\\S]*?)<\\/text>`, "u");
  const match = regex.exec(svg);
  if (match === null) {
    throw new Error(`Missing text element with data-role="${role}"`);
  }
  const attrs = match[1] ?? "";
  const inner = match[2] ?? "";
  const y = Number(/\by="(\d+(?:\.\d+)?)"/u.exec(attrs)?.[1]);
  const fontSize = Number(/\bfont-size="(\d+(?:\.\d+)?)"/u.exec(attrs)?.[1]);
  const dyMatches = [...inner.matchAll(/\bdy="(\d+(?:\.\d+)?)"/gu)].map((m) => Number(m[1]));
  const totalDy = dyMatches.reduce((sum, val) => sum + val, 0);
  return {
    topY: y - Math.ceil(fontSize * 0.75),
    bottomY: y + totalDy + Math.ceil(fontSize * 0.25),
    lineCount: Math.max(1, dyMatches.length),
  };
}

function parseRectBounds(svg: string, pattern: RegExp): { topY: number; bottomY: number } {
  const match = pattern.exec(svg);
  if (match === null) {
    throw new Error(`Missing rect matching ${String(pattern)}`);
  }
  const attrs = match[1] ?? "";
  const y = Number(/\by="(\d+(?:\.\d+)?)"/u.exec(attrs)?.[1]);
  const height = Number(/\bheight="(\d+(?:\.\d+)?)"/u.exec(attrs)?.[1]);
  return { topY: y, bottomY: y + height };
}

function makeItalicTestSvg(fontStyle: "normal" | "italic", fontWeight: 600 | 700): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="200" viewBox="0 0 800 200">` +
    `<rect width="800" height="200" fill="#f7f3eb"/>` +
    `<text x="40" y="120" fill="#d63624" font-family="Figtree" font-size="64" font-weight="${String(fontWeight)}" font-style="${fontStyle}">before opening replies</text>` +
    `</svg>`
  );
}

function assertCoverHeaderBounds(aspectRatio: "1:1" | "4:5"): number {
  const svg = renderChartSvg({ ...WORST_CASE_COVER, aspectRatio });
  const title = parseTextBoundsByRole(svg, "chart-title");
  const accent = parseTextBoundsByRole(svg, "fg-accent-phrase");
  const subtitle = parseTextBoundsByRole(svg, "chart-subtitle");
  const rule = parseRectBounds(svg, /<rect\b([^>]*\bdata-role="fg-cover-rule"[^>]*)\/>/u);
  const pipelineCard = parseRectBounds(svg, /<g data-role="fg-cover-pipeline"><rect\b([^>]*)\/>/u);

  expect(title.lineCount).toBe(3);
  expect(accent.lineCount).toBe(2);
  expect(subtitle.lineCount).toBe(2);
  expect(title.topY).toBeGreaterThan(146);
  expect(title.bottomY).toBeLessThan(accent.topY);
  expect(accent.bottomY).toBeLessThan(subtitle.topY);
  expect(subtitle.bottomY).toBeLessThan(rule.topY);
  return pipelineCard.topY - rule.bottomY;
}

function assertRuleHeaderBounds(aspectRatio: "1:1" | "4:5"): number {
  const svg = renderChartSvg({ ...WORST_CASE_RULE, aspectRatio });
  const title = parseTextBoundsByRole(svg, "chart-title");
  const accent = parseTextBoundsByRole(svg, "fg-accent-phrase");
  const quoteBar = parseRectBounds(
    svg,
    /<rect\b([^>]*\bdata-role="fg-problem-quote-bar"[^>]*)\/>/u,
  );
  const quoteText = parseTextBoundsByRole(svg, "fg-problem-quote");
  const visualCard = parseRectBounds(svg, /<g data-role="fg-visual-block"[^>]*><rect\b([^>]*)\/>/u);

  expect(title.lineCount).toBe(2);
  expect(quoteText.lineCount).toBe(2);
  expect(title.topY).toBeGreaterThan(146);
  expect(title.bottomY).toBeLessThan(accent.topY);
  expect(accent.bottomY).toBeLessThan(quoteBar.topY);
  expect(quoteBar.topY).toBeLessThan(quoteText.topY);
  expect(quoteText.bottomY).toBeLessThan(quoteBar.bottomY);
  return visualCard.topY - quoteBar.bottomY;
}

describe("field_guide_slide multi-line layout & italic TTF rasterization", () => {
  it("keeps worst-case multi-line cover and rule headers non-overlapping in 1:1 and 4:5", () => {
    expect(assertCoverHeaderBounds("1:1")).toBeGreaterThan(0);
    expect(assertCoverHeaderBounds("4:5")).toBeGreaterThan(0);
    expect(assertRuleHeaderBounds("1:1")).toBeGreaterThan(0);
    expect(assertRuleHeaderBounds("4:5")).toBeGreaterThan(0);
  });

  it("bundles Figtree italic TTF weights and rasterizes italic differently from upright PNGs", () => {
    const fontPaths = getBundledFontPaths();
    expect(fontPaths.some((p) => p.endsWith("Figtree-Italic.ttf"))).toBe(true);
    expect(fontPaths.some((p) => p.endsWith("Figtree-SemiBoldItalic.ttf"))).toBe(true);
    expect(fontPaths.some((p) => p.endsWith("Figtree-BoldItalic.ttf"))).toBe(true);

    const boldNormal = svgToPng(makeItalicTestSvg("normal", 700), { width: 800 });
    const boldItalic = svgToPng(makeItalicTestSvg("italic", 700), { width: 800 });
    const semiNormal = svgToPng(makeItalicTestSvg("normal", 600), { width: 800 });
    const semiItalic = svgToPng(makeItalicTestSvg("italic", 600), { width: 800 });
    expect(Buffer.compare(Buffer.from(boldNormal), Buffer.from(boldItalic))).not.toBe(0);
    expect(Buffer.compare(Buffer.from(semiNormal), Buffer.from(semiItalic))).not.toBe(0);
  }, 20_000);
});
