import { describe, expect, it } from "vitest";
import type { VisualAssetDto } from "../../../lib";
import { buildInitialVisualSpecBank } from "./visual-canvas-defaults";
import { hydrateChartSpecFromVisualAsset } from "./visual-canvas-hydrate";

function makeVisualAsset(overrides: Partial<VisualAssetDto>): VisualAssetDto {
  return {
    id: "va-1",
    postId: null,
    templateType: "quadrant",
    title: "Saved Title",
    specJson: { items: [], theme: "midnight_enamel" },
    watermarkHandle: "@saved",
    disclaimerText: "Lived receipts.",
    widthPx: 2000,
    heightPx: 2000,
    renderedPngPath: null,
    carouselSlideOrder: 1,
    numericQaVerified: true,
    createdAt: "2026-12-26T00:00:00.000Z",
    updatedAt: "2026-12-26T00:00:00.000Z",
    ...overrides,
  };
}

function assertQuadrantAndRankingHydration() {
  const bank = buildInitialVisualSpecBank("@builder");
  const quadrant = hydrateChartSpecFromVisualAsset(
    makeVisualAsset({
      templateType: "quadrant",
      specJson: {
        subtitle: "Q Sub",
        axisXLabel: "Slow <-> Fast",
        axisYLabel: "Low <-> High",
        theme: "porcelain_white",
        items: [{ id: "p1", label: "SQLite", x: 50, y: 70, tone: "green", debatable: true }],
      },
    }),
    bank,
  );
  expect(quadrant).toMatchObject({
    kind: "quadrant",
    theme: "porcelain",
    xAxis: { leftLabel: "Slow", rightLabel: "Fast" },
    yAxis: { bottomLabel: "Low", topLabel: "High" },
    points: [{ id: "p1", label: "SQLite", x: 50, y: 70, tone: "green", debatable: true }],
  });

  const ranking = hydrateChartSpecFromVisualAsset(
    makeVisualAsset({
      templateType: "unfair_ranking",
      specJson: {
        axisXLabel: "Impact",
        items: [{ rank: 1, label: "Ship daily", score: 92, valueLabel: "92/100", tone: "amber" }],
      },
    }),
    bank,
    "Override Ranking Title",
  );
  return ranking;
}

function hydrateBeforeAfterAndPrice() {
  const bank = buildInitialVisualSpecBank("@builder");
  const beforeAfter = hydrateChartSpecFromVisualAsset(
    makeVisualAsset({
      templateType: "before_after",
      specJson: {
        items: [
          { side: "before", label: "Old", date: "D1", headline: "Zero", points: "A | B" },
          {
            side: "after",
            label: "New",
            date: "D30",
            headline: "Win",
            points: "C | D",
            deltaBadge: "5x",
            takeaway: "Ship",
          },
        ],
      },
    }),
    bank,
  );
  expect(beforeAfter).toMatchObject({
    kind: "before_after",
    deltaBadge: "5x",
    takeaway: "Ship",
    before: { label: "Old", points: ["A", "B"] },
    after: { label: "New", points: ["C", "D"] },
  });

  return hydrateChartSpecFromVisualAsset(
    makeVisualAsset({
      templateType: "price_breakdown",
      specJson: {
        axisYLabel: "Cash Burn: $25",
        items: [{ label: "VPS", amount: 25, formattedValue: "$25", highlight: true }],
      },
    }),
    bank,
  );
}

function hydrateTableCases() {
  const bank = buildInitialVisualSpecBank("@builder");
  const colTable = hydrateChartSpecFromVisualAsset(
    makeVisualAsset({
      templateType: "table",
      specJson: { items: [{ rowIndex: 0, Tool: "SQLite", Speed: "3ms", highlight: true }] },
    }),
    bank,
  );
  expect(colTable).toMatchObject({
    kind: "table",
    columns: [
      { label: "Tool", align: "left" },
      { label: "Speed", align: "left" },
    ],
    rows: [{ cells: ["SQLite", "3ms"], highlight: true }],
  });

  const pipeTable = hydrateChartSpecFromVisualAsset(
    makeVisualAsset({
      templateType: "table",
      title: "",
      watermarkHandle: "",
      disclaimerText: "",
      specJson: { items: [{ rowIndex: 1, cells: "A | B | C" }] },
    }),
    bank,
  );
  expect(pipeTable).toMatchObject({
    kind: "table",
    title: bank.table.title,
    rows: [{ cells: ["A", "B", "C"] }],
  });

  return {
    bank,
    emptyTable: hydrateChartSpecFromVisualAsset(
      makeVisualAsset({ templateType: "table", specJson: { items: [] } }),
      bank,
    ),
  };
}

describe("hydrateChartSpecFromVisualAsset", () => {
  it("hydrates quadrant and unfair_ranking saved visual assets", () => {
    expect(assertQuadrantAndRankingHydration()).toMatchObject({
      kind: "unfair_ranking",
      title: "Override Ranking Title",
      metricLabel: "Impact",
      items: [{ rank: 1, label: "Ship daily", score: 92, valueLabel: "92/100", tone: "amber" }],
    });
  });

  it("hydrates before_after and price_breakdown saved visual assets", () => {
    expect(hydrateBeforeAfterAndPrice()).toMatchObject({
      kind: "price_breakdown",
      totalLabel: "Cash Burn",
      totalValue: "$25",
      items: [{ label: "VPS", amount: 25, formattedValue: "$25", highlight: true }],
    });
  });

  it("hydrates table visual assets in both column-keyed and pipe-delimited formats with fallbacks", () => {
    const { bank, emptyTable } = hydrateTableCases();
    expect(emptyTable).toMatchObject({ kind: "table", rows: bank.table.rows });
  });
});
