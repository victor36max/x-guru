import { describe, expect, it } from "vitest";
import {
  getBundledFontPaths,
  renderChartSvg,
  svgToPng,
  type FieldGuideSlideChartSpec,
} from "./index.js";
import { estimateTextWidthPx, unescapeXml } from "./text-utils.js";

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

function parseTextMetricsByRole(
  svg: string,
  role: string,
): { readonly x: number; readonly fontSize: number; readonly text: string } {
  const regex = new RegExp(`<text\\b([^>]*\\bdata-role="${role}"[^>]*)>([\\s\\S]*?)<\\/text>`, "u");
  const match = regex.exec(svg);
  if (match === null) {
    throw new Error(`Missing text element with data-role="${role}"`);
  }
  const attrs = match[1] ?? "";
  const inner = (match[2] ?? "").replaceAll(/<[^>]+>/gu, "");
  return {
    x: Number(/\bx="(\d+(?:\.\d+)?)"/u.exec(attrs)?.[1]),
    fontSize: Number(/\bfont-size="(\d+(?:\.\d+)?)"/u.exec(attrs)?.[1]),
    text: unescapeXml(inner),
  };
}

function parseWatermarkMetrics(svg: string): { readonly rightX: number; readonly text: string } {
  const match =
    /<g data-role="watermark"[^>]*>[\s\S]*?<text\b([^>]*)>([\s\S]*?)<\/text><\/g>/u.exec(svg);
  if (match === null) {
    throw new Error("Missing watermark group");
  }
  const attrs = match[1] ?? "";
  const x = Number(/\bx="(\d+(?:\.\d+)?)"/u.exec(attrs)?.[1]);
  const fontSize = Number(/\bfont-size="(\d+(?:\.\d+)?)"/u.exec(attrs)?.[1]);
  const text = unescapeXml(match[2] ?? "");
  return { rightX: x + Math.ceil(estimateTextWidthPx(text, fontSize)), text };
}

function assertComparisonVerticalSeparation(aspectRatio: "1:1" | "4:5"): number {
  const svg = renderChartSvg({
    ...WORST_CASE_RULE,
    aspectRatio,
    visual: {
      kind: "comparison",
      caption: "Observed across 30 consecutive original posts in Dec 2026",
      comparison: {
        leftLabel: "COLD STRANGER REPLIES",
        leftValue: "145 views average per cold reply post",
        leftSub:
          "Filtered out of the For You feed whenever no mutual conversation history exists between accounts",
        rightLabel: "MUTUAL CONVERSATION",
        rightValue: "2,480 views average with 4x mutual boost",
        rightSub:
          "Triggers strong reciprocal conversation signals inside the critical first two hours after posting",
      },
    },
  });
  let minGap = Number.POSITIVE_INFINITY;
  for (const side of ["left", "right"] as const) {
    const card = parseRectBounds(
      svg,
      new RegExp(`<rect\\b([^>]*\\bdata-role="fg-comp-${side}-card"[^>]*)\\/>`, "u"),
    );
    const label = parseTextBoundsByRole(svg, `fg-comp-${side}-label`);
    const value = parseTextBoundsByRole(svg, `fg-comp-${side}-value`);
    const sub = parseTextBoundsByRole(svg, `fg-comp-${side}-sub`);

    expect(value.lineCount).toBe(2);
    expect(sub.lineCount).toBe(2);
    expect(label.topY).toBeGreaterThan(card.topY);
    expect(label.bottomY).toBeLessThan(value.topY);
    expect(value.bottomY).toBeLessThan(sub.topY);
    expect(sub.bottomY).toBeLessThan(card.bottomY);
    minGap = Math.min(minGap, value.topY - label.bottomY, sub.topY - value.bottomY);
  }
  return minGap;
}

function assertFooterNonOverlap(aspectRatio: "1:1" | "4:5"): number {
  const svg = renderChartSvg({
    ...WORST_CASE_RULE,
    aspectRatio,
    slideNumber: 12,
    totalSlides: 12,
    watermarkHandle: "@extremely_long_builder_handle_2026",
    disclaimer:
      "Methodology: Measured across 30 consecutive original posts with verified audience logs and zero engagement pods.",
  });
  const wm = parseWatermarkMetrics(svg);
  const disc = parseTextMetricsByRole(svg, "disclaimer");
  const slide = parseTextMetricsByRole(svg, "slide-number");

  const discHalfW = Math.ceil(estimateTextWidthPx(disc.text, disc.fontSize) / 2);
  const discLeft = disc.x - discHalfW;
  const discRight = disc.x + discHalfW;
  const slideLeft = slide.x - Math.ceil(estimateTextWidthPx(slide.text, slide.fontSize));

  expect(discLeft).toBeGreaterThan(wm.rightX);
  expect(discRight).toBeLessThan(slideLeft);
  return Math.min(discLeft - wm.rightX, slideLeft - discRight);
}

describe("field_guide_slide multi-line layout & italic TTF rasterization", () => {
  it("keeps worst-case multi-line cover and rule headers non-overlapping in 1:1 and 4:5", () => {
    expect(assertCoverHeaderBounds("1:1")).toBeGreaterThan(0);
    expect(assertCoverHeaderBounds("4:5")).toBeGreaterThan(0);
    expect(assertRuleHeaderBounds("1:1")).toBeGreaterThan(0);
    expect(assertRuleHeaderBounds("4:5")).toBeGreaterThan(0);
  });

  it("prevents vertical text overlap in comparison cards with caption and 2-line value/subtext", () => {
    expect(assertComparisonVerticalSeparation("1:1")).toBeGreaterThanOrEqual(16);
    expect(assertComparisonVerticalSeparation("4:5")).toBeGreaterThanOrEqual(16);
  });

  it("keeps footer disclaimer inside the clear gap between long watermark and slide number", () => {
    expect(assertFooterNonOverlap("1:1")).toBeGreaterThanOrEqual(24);
    expect(assertFooterNonOverlap("4:5")).toBeGreaterThanOrEqual(24);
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
