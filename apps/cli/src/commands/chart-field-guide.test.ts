import { describe, expect, it } from "vitest";
import { toVisualAssetSpec } from "./chart-asset.js";
import { parseChartSpec } from "./chart-spec.js";

const COVER_INPUT = {
  kind: "field_guide_slide",
  variant: "cover",
  aspectRatio: "1:1",
  eyebrow: "X-GURU / FIELD GUIDE",
  editionTag: "DEC 2026",
  title: "Field Guide Cover",
  accentPhrase: "built for saves",
  watermarkHandle: "@cli_user",
  slideNumber: 1,
  totalSlides: 5,
  pipelineSteps: [{ label: "Draft", detail: "5 hooks", highlight: true }],
  summaryParagraphs: ["Short summary."],
  tocHeading: "INSIDE",
  tocItems: [{ number: "01", label: "First rule" }],
};

const RULE_INPUT = {
  kind: "field_guide_slide",
  variant: "rule",
  aspectRatio: "4:5",
  eyebrow: "X-GURU / FIELD GUIDE",
  title: "Rule Slide",
  watermarkHandle: "@cli_user",
  slideNumber: 2,
  totalSlides: 5,
  ruleNumber: "01",
  problemQuote: '"Low views"',
  visual: {
    kind: "bars",
    caption: "Weights",
    bars: [{ label: "Original", valueLabel: "100%", score: 100, accent: true }],
    comparison: {
      leftLabel: "A",
      leftValue: "1",
      leftSub: "x",
      rightLabel: "B",
      rightValue: "4",
      rightSub: "y",
    },
    flow: [{ label: "Step", sub: "Go", accent: true }],
    callout: { badge: "RULE", stat: "4x", caption: "Lift" },
  },
  mistakeHeading: "The mistake",
  mistakeBody: "Cold replies first.",
  dataHeading: "The data",
  dataRows: [{ label: "Mutual", value: "20 pts", highlight: true }],
  proofNote: "Measured locally.",
  fixLabel: "THE FIX",
  fixThesis: "Ship original first.",
  fixSteps: [{ title: "Draft", detail: "5 hooks" }],
};

describe("CLI parseChartSpec & toVisualAssetSpec for field_guide_slide", () => {
  it("parses cover and rule field_guide_slide specs with all 4 visual blocks", () => {
    const cover = parseChartSpec(COVER_INPUT);
    expect(cover.kind).toBe("field_guide_slide");
    expect(toVisualAssetSpec(cover).items.some((i) => i["rowKind"] === "pipeline")).toBe(true);

    const rule = parseChartSpec(RULE_INPUT);
    expect(rule.kind).toBe("field_guide_slide");
    expect(toVisualAssetSpec(rule).items.some((i) => i["rowKind"] === "visual_callout")).toBe(true);
  });

  it("rejects missing variant or missing visual.kind", () => {
    expect(() => parseChartSpec({ ...COVER_INPUT, variant: undefined })).toThrow(/variant/u);
    expect(() => parseChartSpec({ ...RULE_INPUT, visual: { caption: "No kind" } })).toThrow(
      /visual\.kind/u,
    );
  });
});
