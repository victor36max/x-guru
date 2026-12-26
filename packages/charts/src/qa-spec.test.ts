import { describe, expect, it } from "vitest";
import {
  extractNumericQaItems,
  validateChartSpec,
  type BeforeAfterChartSpec,
  type PriceBreakdownChartSpec,
  type QuadrantChartSpec,
  type TableChartSpec,
  type UnfairRankingChartSpec,
} from "./index.js";

describe("validateChartSpec — quadrant specs", () => {
  it("flags quadrant errors and viral-readiness warnings", () => {
    const badQuadrant: QuadrantChartSpec = {
      kind: "quadrant",
      title: "",
      watermarkHandle: "@",
      xAxis: { leftLabel: "L", rightLabel: "R" },
      yAxis: { topLabel: "T", bottomLabel: "B" },
      points: [],
    };
    const warnQuadrant: QuadrantChartSpec = {
      kind: "quadrant",
      title: "A".repeat(100),
      watermarkHandle: "@tester",
      disclaimer: "Vibes only.",
      xAxis: { leftLabel: "L", rightLabel: "R" },
      yAxis: { topLabel: "T", bottomLabel: "B" },
      points: [{ id: "p1", label: "Pin 1", x: 140, y: -120 }],
    };

    expect(validateChartSpec(badQuadrant).issues.map((i) => i.code)).toEqual(
      expect.arrayContaining([
        "EMPTY_TITLE",
        "MISSING_WATERMARK",
        "NO_DISCLAIMER",
        "EMPTY_QUADRANT_POINTS",
      ]),
    );
    expect(validateChartSpec(warnQuadrant).issues.map((i) => i.code)).toEqual(
      expect.arrayContaining(["LONG_TITLE", "NO_DEBATABLE_PIN", "COORDINATE_OUT_OF_RANGE"]),
    );
  });
});

describe("validateChartSpec — ranking specs", () => {
  it("flags empty and oversized unfair ranking specs", () => {
    const emptyRanking: UnfairRankingChartSpec = {
      kind: "unfair_ranking",
      title: "Rank",
      watermarkHandle: "@tester",
      items: [],
    };
    const longRanking: UnfairRankingChartSpec = {
      kind: "unfair_ranking",
      title: "Top 9",
      watermarkHandle: "@tester",
      disclaimer: "Not advice",
      items: Array.from({ length: 9 }, (_, idx) => ({
        rank: idx + 1,
        label: `Item ${String(idx + 1)}`,
      })),
    };

    expect(validateChartSpec(emptyRanking).issues.map((i) => i.code)).toContain(
      "EMPTY_RANKING_ITEMS",
    );
    expect(validateChartSpec(longRanking).issues.map((i) => i.code)).toContain(
      "TOO_MANY_RANKING_ITEMS",
    );
  });
});

describe("validateChartSpec — before/after specs", () => {
  it("flags missing or identical dates on before/after cards", () => {
    const missingDate: BeforeAfterChartSpec = {
      kind: "before_after",
      title: "Compare",
      watermarkHandle: "@tester",
      before: { label: "Before", date: "", headline: "10", points: [] },
      after: { label: "After", date: "Dec 2026", headline: "20", points: [] },
    };
    const identicalDates: BeforeAfterChartSpec = {
      kind: "before_after",
      title: "Compare 2",
      watermarkHandle: "@tester",
      before: { label: "Before", date: "Dec 2026", headline: "10", points: [] },
      after: { label: "After", date: "Dec 2026", headline: "20", points: [] },
    };

    expect(validateChartSpec(missingDate).issues.map((i) => i.code)).toContain(
      "MISSING_COMPARISON_DATE",
    );
    expect(validateChartSpec(identicalDates).issues.map((i) => i.code)).toContain(
      "IDENTICAL_COMPARISON_DATES",
    );
  });
});

describe("validateChartSpec — breakdown and table specs", () => {
  it("flags invalid breakdown amounts and table structure issues", () => {
    const badBreakdown: PriceBreakdownChartSpec = {
      kind: "price_breakdown",
      title: "Cost",
      watermarkHandle: "@tester",
      totalLabel: "Total",
      totalValue: "$100",
      items: [{ label: "Oops", amount: -10, formattedValue: "-$10" }],
    };
    const emptyBreakdown: PriceBreakdownChartSpec = {
      ...badBreakdown,
      items: [],
    };
    const badTable: TableChartSpec = {
      kind: "table",
      title: "Table",
      watermarkHandle: "@tester",
      columns: [{ label: "Only One" }],
      rows: [],
    };
    const mismatchTable: TableChartSpec = {
      kind: "table",
      title: "Table 2",
      watermarkHandle: "@tester",
      disclaimer: "Not advice",
      columns: [{ label: "A" }, { label: "B" }],
      rows: [{ cells: ["Only 1 cell"] }],
    };

    expect(validateChartSpec(badBreakdown).issues.map((i) => i.code)).toContain(
      "INVALID_BREAKDOWN_AMOUNT",
    );
    expect(validateChartSpec(emptyBreakdown).issues.map((i) => i.code)).toContain(
      "EMPTY_BREAKDOWN_ITEMS",
    );
    expect(validateChartSpec(badTable).issues.map((i) => i.code)).toEqual(
      expect.arrayContaining(["TOO_FEW_TABLE_COLUMNS", "EMPTY_TABLE_ROWS"]),
    );
    expect(validateChartSpec(mismatchTable).issues.map((i) => i.code)).toContain(
      "ROW_COLUMN_MISMATCH",
    );
  });
});

describe("extractNumericQaItems (Ch 16 numeric QA warning)", () => {
  it("extracts numeric claims from before/after, table, ranking, and breakdown specs", () => {
    const beforeAfterItems = extractNumericQaItems({
      kind: "before_after",
      title: "9 Days Later",
      subtitle: "Batch 1 results",
      watermarkHandle: "@tester",
      deltaBadge: "+94x",
      before: { label: "Before", date: "Nov 29", headline: "1,868 views", points: [] },
      after: { label: "After", date: "Dec 8", headline: "176,602 views", points: [] },
    });
    const tableItems = extractNumericQaItems({
      kind: "table",
      title: "Metrics",
      watermarkHandle: "@tester",
      columns: [{ label: "Plan" }, { label: "Views" }],
      rows: [{ cells: ["Premium", "600"] }],
    });
    const rankingItems = extractNumericQaItems({
      kind: "unfair_ranking",
      title: "Ranking",
      watermarkHandle: "@tester",
      items: [{ rank: 1, label: "First", valueLabel: "99%", score: 99 }],
    });
    const priceItems = extractNumericQaItems({
      kind: "price_breakdown",
      title: "Budget",
      watermarkHandle: "@tester",
      totalLabel: "Total",
      totalValue: "$500",
      items: [{ label: "Rent", amount: 500, formattedValue: "$500" }],
    });

    expect(beforeAfterItems.length).toBeGreaterThanOrEqual(6);
    expect(tableItems).toEqual([
      { field: "rows[0].cells[1]", label: "Views (row 1)", rawValue: "600" },
    ]);
    expect(rankingItems[0]?.rawValue).toContain("99%");
    expect(priceItems).toHaveLength(2);
  });
});
