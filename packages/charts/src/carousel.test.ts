import { describe, expect, it } from "vitest";
import {
  auditCarouselSlides,
  auditRenderedSvg,
  renderChartPng,
  renderChartSvg,
  type TableChartSpec,
} from "./index.js";

function makeSlideSpec(num: number): TableChartSpec {
  return {
    kind: "table",
    title: `Slide ${String(num)} Takeaways`,
    watermarkHandle: "@creator",
    disclaimer: "Based on vibes... Not advice.",
    slideIndicator: { current: num, total: 3 },
    columns: [{ label: "Step" }, { label: "Result" }],
    rows: [{ cells: [`Step ${String(num)}`, `${String(num * 10)}%`] }],
  };
}

describe("auditRenderedSvg standards checks", () => {
  it("catches invalid dimensions, missing watermark/disclaimer, and tiny fonts", () => {
    const brokenSvg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600"><text font-size="10">tiny</text></svg>';
    const report = auditRenderedSvg(brokenSvg, {
      expectedWatermark: "@tester",
      requireDisclaimer: true,
    });
    expect(report.ok).toBe(false);
    expect(report.issues.map((i) => i.code)).toEqual(
      expect.arrayContaining([
        "INVALID_DIMENSIONS",
        "INVALID_VIEWBOX",
        "MISSING_WATERMARK_NODE",
        "MISSING_DISCLAIMER_NODE",
        "FONT_TOO_SMALL",
      ]),
    );
  });

  it("flags mismatched watermark handles on rendered SVGs even when expected handle appears in title", () => {
    const svg = renderChartSvg({
      kind: "table",
      title: "Reviewing @bob metrics",
      watermarkHandle: "@alice",
      columns: [{ label: "A" }, { label: "B" }],
      rows: [{ cells: ["1", "2"] }],
    });
    const report = auditRenderedSvg(svg, { expectedWatermark: "@bob" });
    expect(report.ok).toBe(false);
    expect(report.watermarkHandle).toBe("@alice");
    expect(report.issues.map((i) => i.code)).toContain("WATERMARK_MISMATCH");

    const emptyWatermarkSvg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="2000" height="2000" viewBox="0 0 2000 2000"><g data-role="watermark"></g></svg>';
    const emptyReport = auditRenderedSvg(emptyWatermarkSvg, { expectedWatermark: "@bob" });
    expect(emptyReport.ok).toBe(false);
    expect(emptyReport.watermarkHandle).toBeUndefined();
    expect(emptyReport.issues.map((i) => i.code)).toContain("WATERMARK_MISMATCH");
  });
});

describe("auditCarouselSlides completeness and dimensions QA (Ch 18)", () => {
  it("passes a complete 3-slide 2000x2000 carousel and catches missing slide 2", () => {
    const renderedSlides = [1, 2, 3].map((num) => {
      const spec = makeSlideSpec(num);
      const rendered = renderChartPng(spec);
      return {
        slideNumber: num,
        title: spec.title,
        watermarkHandle: spec.watermarkHandle,
        svg: rendered.svg,
        png: rendered.png,
        width: rendered.width,
        height: rendered.height,
      };
    });

    const okReport = auditCarouselSlides(renderedSlides, {
      expectedTotalSlides: 3,
      expectedWatermarkHandle: "@creator",
    });
    expect(okReport.ok).toBe(true);
    expect(okReport.missingSlides).toEqual([]);

    const withoutSlideTwo = renderedSlides.filter((slide) => slide.slideNumber !== 2);
    const missingReport = auditCarouselSlides(withoutSlideTwo, {
      expectedTotalSlides: 3,
      expectedWatermarkHandle: "@creator",
    });
    expect(missingReport.ok).toBe(false);
    expect(missingReport.missingSlides).toEqual([2]);
    expect(missingReport.issues.map((i) => i.code)).toContain("MISSING_CAROUSEL_SLIDES");
  });
});

describe("auditCarouselSlides media, duplicates, and watermark errors", () => {
  it("detects duplicate slides, bad dimensions, invalid PNGs, >4 slides, and watermark drift", () => {
    const validSvg = renderChartSvg(makeSlideSpec(1));
    const smallPng = renderChartPng(makeSlideSpec(2), { width: 1000 }).png;

    const report = auditCarouselSlides(
      [
        { slideNumber: 1, svg: validSvg, watermarkHandle: "@alice", width: 2000, height: 2000 },
        { slideNumber: 1, svg: validSvg, watermarkHandle: "@bob", width: 1200, height: 1200 },
        { slideNumber: 6, png: smallPng, watermarkHandle: "@bob" },
        { slideNumber: 3, png: new Uint8Array([1, 2, 3]), svg: "<svg></svg>" },
        { slideNumber: 4, watermarkHandle: "@alice" },
      ],
      { expectedTotalSlides: 5, expectedWatermarkHandle: "@alice" },
    );

    expect(report.ok).toBe(false);
    expect(report.duplicateSlides).toContain(1);
    expect(report.missingSlides).toEqual(expect.arrayContaining([2, 5]));
    expect(report.issues.map((i) => i.code)).toEqual(
      expect.arrayContaining([
        "EXCEEDS_MAX_CAROUSEL_SLIDES",
        "SLIDE_NUMBER_OUT_OF_RANGE",
        "SLIDE_DIMENSION_MISMATCH",
        "SLIDE_SVG_AUDIT_FAILED",
        "DUPLICATE_SLIDE_CONTENT",
        "SLIDE_PNG_DIMENSION_MISMATCH",
        "SLIDE_PNG_INVALID",
        "MISSING_CAROUSEL_SLIDES",
        "DUPLICATE_SLIDE_NUMBERS",
        "INCONSISTENT_WATERMARKS",
        "WATERMARK_MISMATCH",
      ]),
    );
  });

  it("rejects empty carousels and invalid expectedTotalSlides", () => {
    const emptyReport = auditCarouselSlides([], { expectedTotalSlides: 0 });
    expect(emptyReport.ok).toBe(false);
    expect(emptyReport.issues.map((i) => i.code)).toEqual(
      expect.arrayContaining(["INVALID_EXPECTED_SLIDE_COUNT", "EMPTY_CAROUSEL"]),
    );
  });
});

describe("auditCarouselSlides SVG-only watermark verification", () => {
  it("enforces expected watermark and consistency on SVG-only carousel slides", () => {
    const slide1Alice = renderChartSvg({ ...makeSlideSpec(1), watermarkHandle: "@alice" });
    const slide2Alice = renderChartSvg({ ...makeSlideSpec(2), watermarkHandle: "@alice" });
    const slide2Bob = renderChartSvg({ ...makeSlideSpec(2), watermarkHandle: "@bob" });

    const validSvgOnly = auditCarouselSlides(
      [
        { slideNumber: 1, svg: slide1Alice },
        { slideNumber: 2, svg: slide2Alice },
      ],
      { expectedTotalSlides: 2, expectedWatermarkHandle: "@alice" },
    );
    expect(validSvgOnly.ok).toBe(true);

    const mismatchedExpected = auditCarouselSlides(
      [
        { slideNumber: 1, svg: slide1Alice },
        { slideNumber: 2, svg: slide2Bob },
      ],
      { expectedTotalSlides: 2, expectedWatermarkHandle: "@alice" },
    );
    expect(mismatchedExpected.ok).toBe(false);
    expect(mismatchedExpected.issues.map((i) => i.code)).toEqual(
      expect.arrayContaining([
        "SLIDE_SVG_AUDIT_FAILED",
        "WATERMARK_MISMATCH",
        "INCONSISTENT_WATERMARKS",
      ]),
    );

    const inconsistentWithoutExpected = auditCarouselSlides(
      [
        { slideNumber: 1, svg: slide1Alice },
        { slideNumber: 2, svg: slide2Bob },
      ],
      { expectedTotalSlides: 2 },
    );
    expect(inconsistentWithoutExpected.ok).toBe(true);
    expect(inconsistentWithoutExpected.issues.map((i) => i.code)).toContain(
      "INCONSISTENT_WATERMARKS",
    );
  });
});
