import { describe, expect, it } from "vitest";
import {
  EDITORIAL_PAPER_COLORS,
  FIELD_GUIDE_PORTRAIT_HEIGHT_PX,
  FIELD_GUIDE_PORTRAIT_WIDTH_PX,
  auditCarouselSlides,
  auditRenderedSvg,
  checkWcagAaContrast,
  extractNumericQaItems,
  getChartDimensions,
  readPngDimensions,
  renderChartPng,
  renderChartSvg,
  serializeFieldGuideVisualItems,
  validateChartSpec,
  type FieldGuideSlideChartSpec,
} from "./index.js";

const SAMPLE_COVER: FieldGuideSlideChartSpec = {
  kind: "field_guide_slide",
  variant: "cover",
  aspectRatio: "1:1",
  eyebrow: "X-GURU / FIELD GUIDE",
  editionTag: "DEC 2026 EDITION",
  title: "How Small Accounts Break Out",
  accentPhrase: "without engagement pods",
  subtitle: "5 operating rules from the Dec 2026 algorithm",
  watermarkHandle: "@xguru_demo",
  disclaimer: "Measured across 30-post batches.",
  slideNumber: 1,
  totalSlides: 5,
  pipelineSteps: [
    { label: "Write 2 Posts", detail: "Pass 5-Check Gate", highlight: true },
    { label: "Stay 2 Hours", detail: "Answer early replies" },
    { label: "5 Peer Replies", detail: "Ask Why? not Thanks" },
    { label: "Grade Batch 30", detail: "Never judge 1 post" },
  ],
  summaryParagraphs: [
    "Small accounts waste 90% of their daily hour replying under accounts who never reply back.",
    "Flip the order: publish original posts first and measure in batches of 30.",
  ],
  tocHeading: "INSIDE",
  tocItems: [
    { number: "01", label: "Posts before replies" },
    { number: "02", label: "The 4x mutual multiplier" },
    { number: "03", label: "Bookmarkable lists > threads" },
  ],
};

const SAMPLE_RULE: FieldGuideSlideChartSpec = {
  kind: "field_guide_slide",
  variant: "rule",
  aspectRatio: "4:5",
  eyebrow: "X-GURU / FIELD GUIDE",
  title: "Write Your Posts First",
  accentPhrase: "before opening replies",
  watermarkHandle: "@xguru_demo",
  disclaimer: "Dec 2026 field notes.",
  slideNumber: 2,
  totalSlides: 5,
  ruleNumber: "01",
  problemQuote: '"I spent 2 hours replying every day and still averaged 80 views."',
  visual: {
    kind: "bars",
    caption: "Relative distribution weight",
    bars: [
      { label: "Original (<2h)", valueLabel: "100%", score: 100, accent: true },
      { label: "Mutual Reply", valueLabel: "75%", score: 75 },
      { label: "Cold Reply", valueLabel: "10%", score: 10 },
    ],
  },
  mistakeHeading: "The mistake",
  mistakeBody: "Opening X straight into notifications drains your sharpest writing energy.",
  dataHeading: "The data",
  dataRows: [
    { label: "Mutual reply", value: "20 pts (4x)", highlight: true },
    { label: "Non-mutual", value: "5 pts" },
    { label: "Daily cap", value: "< 80 / day" },
  ],
  proofNote: "Account audit: 3.4x median lift after shipping Line 1 before replies.",
  fixLabel: "THE FIX",
  fixThesis: "Ship your original post first, then spend 20 minutes replying to real peers.",
  fixSteps: [
    { title: "Draft 5 hooks", detail: "Pick #4 or #5; kill insider openers." },
    { title: "Stay 2 hours", detail: "Answer early commenters with Why?" },
    { title: "Promote reply", detail: "Turn your best reply into tomorrow's post." },
  ],
};

function assertDeterministicCoverAndRule() {
  expect(getChartDimensions(SAMPLE_COVER)).toEqual({ width: 2000, height: 2000 });
  expect(getChartDimensions(SAMPLE_RULE)).toEqual({
    width: FIELD_GUIDE_PORTRAIT_WIDTH_PX,
    height: FIELD_GUIDE_PORTRAIT_HEIGHT_PX,
  });
  const coverA = renderChartPng(SAMPLE_COVER);
  const coverB = renderChartPng(SAMPLE_COVER);
  expect(readPngDimensions(coverA.png)).toEqual({ width: 2000, height: 2000 });
  expect(Buffer.compare(Buffer.from(coverA.png), Buffer.from(coverB.png))).toBe(0);
  expect(coverA.svg).toContain(EDITORIAL_PAPER_COLORS.paperBg);
  expect(coverA.svg).toContain('data-variant="cover"');
  expect(
    auditRenderedSvg(coverA.svg, { expectedWatermark: "@xguru_demo", requireDisclaimer: true }).ok,
  ).toBe(true);

  const ruleA = renderChartPng(SAMPLE_RULE);
  const ruleB = renderChartPng(SAMPLE_RULE);
  expect(readPngDimensions(ruleA.png)).toEqual({ width: 1600, height: 2000 });
  expect(Buffer.compare(Buffer.from(ruleA.png), Buffer.from(ruleB.png))).toBe(0);
  expect(ruleA.svg).toContain('data-variant="rule"');
  expect(ruleA.svg).toContain("2 OF 5");
  expect(
    auditRenderedSvg(ruleA.svg, { expectedWatermark: "@xguru_demo", requireDisclaimer: true }).ok,
  ).toBe(true);
}

function assertAllFourVisualBlocks() {
  const compSpec: FieldGuideSlideChartSpec = {
    ...SAMPLE_RULE,
    aspectRatio: "1:1",
    visual: {
      kind: "comparison",
      caption: "Weight comparison",
      comparison: {
        leftLabel: "Non-Mutual",
        leftValue: "5 pts",
        leftSub: "Low signal",
        rightLabel: "Mutual Reply",
        rightValue: "20 pts (4x)",
        rightSub: "Graph boost",
      },
    },
  };
  const flowSpec: FieldGuideSlideChartSpec = {
    ...SAMPLE_RULE,
    visual: {
      kind: "flow",
      flow: [
        { label: "Read", sub: "3 topics", accent: true },
        { label: "Follow", sub: "Peers first" },
        { label: "Ask 1 Question", sub: "What are you building?" },
      ],
    },
  };
  const calloutSpec: FieldGuideSlideChartSpec = {
    ...SAMPLE_RULE,
    visual: {
      kind: "callout",
      callout: { badge: "48H TTL RULE", stat: "3 Tries", caption: "Rewrite Line 1 after 7 days." },
    },
  };
  expect(renderChartSvg(compSpec)).toContain('data-role="fg-visual-comparison"');
  expect(renderChartSvg(flowSpec)).toContain('data-role="fg-visual-flow-node"');
  expect(renderChartSvg(calloutSpec)).toContain('data-role="fg-visual-callout"');
  expect(extractNumericQaItems(compSpec).length).toBeGreaterThanOrEqual(4);
  expect(extractNumericQaItems(flowSpec).length).toBeGreaterThanOrEqual(3);
  expect(extractNumericQaItems(calloutSpec).length).toBeGreaterThanOrEqual(3);
}

function assertXmlEscapingAndWrapping() {
  const longText = "R&D <script>alert(\"x\")</script> & 'q' ".repeat(14) + "across 99 batches.";
  const coverSvg = renderChartSvg({
    ...SAMPLE_COVER,
    eyebrow: "A&B <GUIDE> & 'NOTES'",
    title: longText,
    accentPhrase: 'Italic <accent> & "quote"',
    summaryParagraphs: [longText, ""],
    watermarkHandle: "super_long_editorial_creator_handle_2026_edition",
    pipelineSteps: [],
    tocItems: [{ number: "01", label: longText }],
  });
  expect(coverSvg).not.toContain("<script>");
  expect(coverSvg).toContain("&lt;script&gt;");
  expect(coverSvg).toContain("<tspan");
  expect(coverSvg).toContain('data-handle="@super_long_editorial_creator_handle_2026_edition"');

  const ruleSvg = renderChartSvg({
    kind: "field_guide_slide",
    variant: "rule",
    eyebrow: "GUIDE",
    title: "Minimal Rule",
    watermarkHandle: "@demo",
    slideNumber: 1,
    totalSlides: 3,
    mistakeBody: longText,
    fixThesis: longText,
  });
  expect(ruleSvg).toContain('data-role="fg-rule-number">01<');
  expect(auditRenderedSvg(ruleSvg, { expectedWatermark: "@demo" }).ok).toBe(true);
}

function assertSpecValidation() {
  const invalid = validateChartSpec({
    kind: "field_guide_slide",
    variant: "cover",
    eyebrow: "",
    title: "Broken",
    watermarkHandle: "@demo",
    slideNumber: 6,
    totalSlides: 4,
    tocItems: [],
  });
  expect(invalid.ok).toBe(false);
  expect(invalid.issues.map((i) => i.code)).toEqual(
    expect.arrayContaining(["EMPTY_FIELD_GUIDE_EYEBROW", "INVALID_SLIDE_RANGE", "EMPTY_COVER_TOC"]),
  );
  const emptyRule = validateChartSpec({
    kind: "field_guide_slide",
    variant: "rule",
    eyebrow: "FIELD GUIDE",
    title: "Empty Body",
    watermarkHandle: "@demo",
    disclaimer: "Notes",
    slideNumber: 1,
    totalSlides: 2,
  });
  expect(emptyRule.ok).toBe(true);
  return emptyRule.issues.map((i) => i.code);
}

function assertSerializationVariants() {
  const variants = [
    serializeFieldGuideVisualItems(SAMPLE_COVER).some((i) => i["rowKind"] === "toc"),
    serializeFieldGuideVisualItems(SAMPLE_RULE).some((i) => i["rowKind"] === "visual_bar"),
    serializeFieldGuideVisualItems({
      ...SAMPLE_RULE,
      visual: {
        kind: "comparison",
        comparison: { leftLabel: "A", leftValue: "1", rightLabel: "B", rightValue: "2" },
      },
    }).some((i) => i["rowKind"] === "visual_comparison"),
    serializeFieldGuideVisualItems({
      ...SAMPLE_RULE,
      visual: { kind: "flow", flow: [{ label: "S" }] },
    }).some((i) => i["rowKind"] === "visual_flow"),
    serializeFieldGuideVisualItems({
      ...SAMPLE_RULE,
      visual: { kind: "callout", callout: { stat: "4x", caption: "L" } },
    }).some((i) => i["rowKind"] === "visual_callout"),
  ];
  return variants.every(Boolean);
}

function assertPaperContrastAndCarouselAudit() {
  const p = EDITORIAL_PAPER_COLORS;
  expect(checkWcagAaContrast(p.inkPrimary, p.paperBg).passes).toBe(true);
  expect(checkWcagAaContrast(p.inkSecondary, p.paperBg).passes).toBe(true);
  expect(checkWcagAaContrast(p.vermilionInk, p.paperBg).passes).toBe(true);
  expect(checkWcagAaContrast(p.vermilionTextOnFill, p.vermilionAccent).passes).toBe(true);
  expect(checkWcagAaContrast(p.vermilionAccent, p.paperBg, true).passes).toBe(true);

  const s1 = renderChartPng({ ...SAMPLE_COVER, aspectRatio: "4:5", totalSlides: 2 });
  const s2 = renderChartPng({ ...SAMPLE_RULE, aspectRatio: "4:5", totalSlides: 2 });
  return auditCarouselSlides(
    [
      { slideNumber: 1, svg: s1.svg, png: s1.png, width: s1.width, height: s1.height },
      { slideNumber: 2, svg: s2.svg, png: s2.png, width: s2.width, height: s2.height },
    ],
    { expectedTotalSlides: 2, expectedWatermarkHandle: "@xguru_demo" },
  );
}

describe("field_guide_slide rendering", () => {
  it("renders cover (2000x2000) and rule (1600x2000 4:5) deterministically", () => {
    assertDeterministicCoverAndRule();
    expect(getChartDimensions(SAMPLE_COVER).width).toBe(2000);
  }, 20_000);

  it("renders all 4 rule schematic visual blocks and extracts numeric QA", () => {
    assertAllFourVisualBlocks();
    expect(extractNumericQaItems(SAMPLE_RULE).length).toBeGreaterThan(0);
  });

  it("escapes XML special characters and wraps long strings cleanly", () => {
    assertXmlEscapingAndWrapping();
    expect(renderChartSvg(SAMPLE_COVER)).toContain('data-chart-kind="field_guide_slide"');
  });
});

describe("field_guide_slide QA, contrast & 4:5 carousel audit", () => {
  it("validates spec issues and serializes all field guide variants", () => {
    expect(assertSpecValidation()).toContain("EMPTY_RULE_BODY");
    expect(assertSerializationVariants()).toBe(true);
  });

  it("enforces WCAG AA contrast on warm paper and passes 4:5 carousel QA", () => {
    expect(assertPaperContrastAndCarouselAudit().ok).toBe(true);
  }, 20_000);
});
