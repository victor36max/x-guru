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

describe("extractNumericQaItems — extended visible text fields (Ch 16)", () => {
  it("extracts before/after points, labels, takeaway, and ranking notes", () => {
    const beforeAfterItems = extractNumericQaItems({
      kind: "before_after",
      title: "Same Lines, Different Week",
      watermarkHandle: "@tester",
      takeaway: "Never bury a post that passed the 5-Check Gate after 1 quiet afternoon.",
      before: {
        label: "ATTEMPT #1",
        date: "Nov 29",
        headline: "Quiet",
        points: ["Posted late with 2 replies", "No numbers here"],
      },
      after: {
        label: "ATTEMPT #2",
        date: "Dec 8",
        headline: "Loud",
        points: ["967 replies & 2,700 follows"],
      },
    });
    expect(beforeAfterItems.map((i) => i.field)).toEqual(
      expect.arrayContaining([
        "before.label",
        "before.points[0]",
        "after.label",
        "after.points[0]",
        "takeaway",
      ]),
    );

    const rankingItems = extractNumericQaItems({
      kind: "unfair_ranking",
      title: "Habits",
      watermarkHandle: "@tester",
      metricLabel: "TOP 100 LEVERAGE",
      items: [{ rank: 1, label: "Write hooks", note: "Line 4 and 5 are real" }],
    });
    expect(rankingItems.map((i) => i.field)).toEqual(
      expect.arrayContaining(["metricLabel", "items[0]", "items[0].note"]),
    );
  });
});

describe("extractNumericQaItems — breakdown and table notes (Ch 16)", () => {
  it("extracts breakdown unit/share/note and table headers/summaryNote", () => {
    const breakdownItems = extractNumericQaItems({
      kind: "price_breakdown",
      title: "Sprint",
      watermarkHandle: "@tester",
      totalLabel: "60-MINUTE BUDGET",
      totalValue: "60 min",
      unit: "Split 20 / 20 / 20",
      items: [
        {
          label: "Replies",
          amount: 20,
          formattedValue: "20 min",
          shareLabel: "33% share",
          note: "5 replies minimum",
        },
      ],
    });
    expect(breakdownItems.map((i) => i.field)).toEqual(
      expect.arrayContaining([
        "totalLabel",
        "totalValue",
        "unit",
        "items[0]",
        "items[0].shareLabel",
        "items[0].note",
      ]),
    );

    const tableItems = extractNumericQaItems({
      kind: "table",
      title: "Baselines",
      watermarkHandle: "@tester",
      summaryNote: "Under-1K creators face a ~100-view median ceiling.",
      columns: [{ label: "Plan" }, { label: "30-Day Views" }],
      rows: [{ cells: ["Free", "< 100"] }],
    });
    expect(tableItems.map((i) => i.field)).toEqual(
      expect.arrayContaining(["columns[1].label", "rows[0].cells[1]", "summaryNote"]),
    );
  });
});

describe("extractNumericQaItems — quadrant labels and badges (Ch 16)", () => {
  it("extracts numeric axis labels, zone labels, and point badges", () => {
    const quadrantItems = extractNumericQaItems({
      kind: "quadrant",
      title: "Stack Map",
      watermarkHandle: "@tester",
      xAxis: { leftLabel: "0 SIGNAL", rightLabel: "100 SIGNAL" },
      yAxis: { topLabel: "1-DAY SHIP", bottomLabel: "90-DAY PAIN" },
      quadrantLabels: { topLeft: "Tier 3", topRight: "Tier 1" },
      points: [{ id: "p1", label: "SQLite", badge: "V2", x: 75, y: 80 }],
    });
    expect(quadrantItems.map((i) => i.field)).toEqual(
      expect.arrayContaining([
        "xAxis.leftLabel",
        "xAxis.rightLabel",
        "yAxis.topLabel",
        "yAxis.bottomLabel",
        "quadrantLabels.topLeft",
        "quadrantLabels.topRight",
        "points.p1",
        "points.p1.badge",
      ]),
    );
  });
});
