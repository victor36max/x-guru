import { describe, expect, it } from "vitest";
import {
  checkWcagAaContrast,
  getContrastRatio,
  readPngDimensions,
  renderChartSvg,
  wrapText,
} from "./index.js";

describe("template empty states", () => {
  it("renders graceful empty states for ranking, breakdown, and table templates", () => {
    const emptyRanking = renderChartSvg({
      kind: "unfair_ranking",
      title: "Empty Ranking",
      watermarkHandle: "creator",
      theme: "porcelain",
      items: [],
    });
    const emptyBreakdown = renderChartSvg({
      kind: "price_breakdown",
      title: "Empty Breakdown",
      watermarkHandle: "creator",
      theme: "porcelain",
      totalLabel: "TOTAL",
      totalValue: "$0",
      showStackedBar: false,
      items: [],
    });
    const emptyTable = renderChartSvg({
      kind: "table",
      title: "Empty Table",
      watermarkHandle: "creator",
      theme: "porcelain",
      columns: [],
      rows: [],
    });

    expect(emptyRanking).toContain("Add ranking items");
    expect(emptyBreakdown).toContain("Add line items");
    expect(emptyTable).toContain("Add table columns");
  });
});

describe("template porcelain variants and edge shares", () => {
  it("handles micro percentages, custom share labels, and porcelain variants", () => {
    const breakdownSvg = renderChartSvg({
      kind: "price_breakdown",
      title: "Micro Share",
      watermarkHandle: "creator",
      totalLabel: "TOTAL",
      totalValue: "$1,000",
      items: [
        { label: "Major", amount: 999, formattedValue: "$999" },
        { label: "Tiny", amount: 1, formattedValue: "$1" },
        { label: "Zero", amount: 0, formattedValue: "$0", shareLabel: "FREE" },
      ],
    });
    const beforeAfterSvg = renderChartSvg({
      kind: "before_after",
      title: "Before & After Porcelain",
      watermarkHandle: "@creator",
      theme: "porcelain",
      before: { label: "Before", date: "Nov 29", headline: "100 views", points: ["Quiet"] },
      after: { label: "After", date: "Dec 8", headline: "10K views", points: ["Loud"] },
    });
    const tableSvg = renderChartSvg({
      kind: "table",
      title: "Simple Porcelain Table",
      watermarkHandle: "@creator",
      theme: "porcelain",
      columns: [{ label: "A" }, { label: "B" }],
      rows: [{ cells: ["Row 1", "10"] }, { cells: ["Row 2", "20"], highlight: true }],
    });

    expect(breakdownSvg).toContain("&lt;1%");
    expect(breakdownSvg).toContain("FREE");
    expect(beforeAfterSvg).toContain('data-role="before-date"');
    expect(tableSvg).toContain('data-role="table-row"');
  });
});

describe("WCAG contrast, text wrapping, and PNG header utilities", () => {
  it("computes exact WCAG contrast ratios and rejects invalid hex values", () => {
    expect(getContrastRatio("#ffffff", "#000000")).toBe(21);
    expect(getContrastRatio("#fff", "#000")).toBe(21);
    expect(checkWcagAaContrast("#475569", "#f8fafc").passes).toBe(true);
    expect(checkWcagAaContrast("#94a3b8", "#f8fafc", false).passes).toBe(false);
    expect(checkWcagAaContrast("#64748b", "#f8fafc", true).passes).toBe(true);
    expect(() => getContrastRatio("not-a-hex", "#000000")).toThrow(/Invalid hex/u);
  });

  it("wraps and truncates long tokens without overflowing", () => {
    expect(wrapText("", 400, 36, 2)).toEqual([]);
    expect(wrapText("Short line", 400, 36, 0)).toEqual([]);
    const wrapped = wrapText(
      "SupercalifragilisticexpialidociousTokenThatExceedsOneLine and another word",
      240,
      36,
      2,
    );
    expect(wrapped.length).toBeLessThanOrEqual(2);
    expect(wrapped[0]).toContain("...");
  });

  it("rejects malformed PNG buffers when reading dimensions", () => {
    expect(() => readPngDimensions(new Uint8Array(10))).toThrow(/too short/u);
    expect(() => readPngDimensions(new Uint8Array(32))).toThrow(/PNG signature/u);

    const badChunk = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x58, 0x58, 0x58, 0x58, 0, 0, 7,
      0xd0, 0, 0, 7, 0xd0,
    ]);
    expect(() => readPngDimensions(badChunk)).toThrow(/IHDR/u);
  });
});
