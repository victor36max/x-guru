import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { toVisualAssetSpec } from "./commands/chart-asset.js";
import { parseChartSpec } from "./commands/chart-spec.js";
import { runCli } from "./index.js";
import {
  FIXED_NOW,
  cleanupTempDataDir,
  createTempDataDir,
  execCliJson,
  getNestedId,
  seedPublishedPosts,
} from "./test-helpers.js";

const cleanups: (() => void)[] = [];

function makeDir(prefix = "xguru-cli-reg-"): string {
  const dir = createTempDataDir(prefix);
  cleanups.push(() => {
    cleanupTempDataDir(dir);
  });
  return dir;
}

afterEach(() => {
  while (cleanups.length > 0) {
    cleanups.pop()?.();
  }
});

const QUADRANT_SPEC = {
  kind: "quadrant",
  title: "Developer Databases",
  subtitle: "2026 Indie Edition",
  watermarkHandle: "@builder",
  watermarkPosition: "top-right",
  includeDefaultDisclaimer: true,
  theme: "midnight",
  slideIndicator: { current: 1, total: 2 },
  xAxis: { leftLabel: "Slow", rightLabel: "Fast" },
  yAxis: { topLabel: "Simple", bottomLabel: "Complex" },
  quadrantLabels: { topRight: "Sweet Spot" },
  points: [
    {
      id: "sqlite",
      label: "SQLite WAL",
      x: 80,
      y: 85,
      badge: "#1",
      debatable: true,
      tone: "cobalt",
    },
  ],
} as const;

const ALL_FIVE_SPECS = [
  QUADRANT_SPEC,
  {
    kind: "unfair_ranking",
    title: "Local-First Stacks",
    watermarkHandle: "@builder",
    includeDefaultDisclaimer: true,
    metricLabel: "Speed",
    items: [
      {
        rank: 1,
        label: "SQLite WAL",
        valueLabel: "0.2ms",
        score: 95,
        note: "Local",
        debatable: true,
        tone: "green",
      },
    ],
  },
  {
    kind: "before_after",
    title: "Deploy Pipeline",
    watermarkHandle: "@builder",
    includeDefaultDisclaimer: true,
    theme: "porcelain",
    before: {
      label: "Before",
      date: "Jan 2025",
      headline: "45m CI",
      points: ["Flaky"],
      tone: "scarlet",
    },
    after: {
      label: "After",
      date: "Dec 2026",
      headline: "90s CI",
      points: ["6 gates"],
      tone: "green",
    },
    deltaBadge: "-96%",
    takeaway: "Ship daily",
  },
  {
    kind: "price_breakdown",
    title: "Monthly Solo Stack",
    watermarkHandle: "@builder",
    includeDefaultDisclaimer: true,
    totalLabel: "Total / mo",
    totalValue: "$42",
    unit: "USD",
    showStackedBar: true,
    items: [
      {
        label: "VPS",
        amount: 24,
        formattedValue: "$24",
        shareLabel: "57%",
        note: "EU",
        highlight: true,
        tone: "amber",
      },
      { label: "Domain", amount: 18, formattedValue: "$18" },
    ],
  },
  {
    kind: "table",
    title: "Sync Modes",
    watermarkHandle: "@builder",
    includeDefaultDisclaimer: true,
    summaryNote: "Offline first",
    columns: [
      { label: "Mode", align: "left", widthRatio: 0.4 },
      { label: "Cost", align: "right", widthRatio: 0.6 },
    ],
    rows: [
      { cells: ["Offline", "$0"], highlight: true, tone: "cobalt" },
      { cells: ["On-Demand", "$0.01"] },
    ],
  },
] as const;

const INVALID_SPECS: readonly unknown[] = [
  null,
  [],
  { kind: "quadrant", title: "Missing axes", watermarkHandle: "@a" },
  {
    kind: "quadrant",
    title: "Bad point",
    watermarkHandle: "@a",
    xAxis: { leftLabel: "L", rightLabel: "R" },
    yAxis: { topLabel: "T", bottomLabel: "B" },
    points: [{ id: "1", label: "P", x: "nan", y: 0 }],
  },
  {
    kind: "unfair_ranking",
    title: "Bad rank",
    watermarkHandle: "@a",
    items: [{ rank: true, label: "X" }],
  },
  {
    kind: "before_after",
    title: "Bad points",
    watermarkHandle: "@a",
    before: { label: "B", date: "D", headline: "H", points: [123] },
  },
  { kind: "price_breakdown", title: "Missing total", watermarkHandle: "@a", items: [] },
  {
    kind: "table",
    title: "Bad cols",
    watermarkHandle: "@a",
    columns: [{ label: "A", align: "bad" }],
    rows: [],
  },
  { kind: "quadrant", title: 123, watermarkHandle: "@a" },
  { kind: "quadrant", title: "Bad subtitle", subtitle: 99, watermarkHandle: "@a" },
  { kind: "quadrant", title: "Bad theme", theme: "neon", watermarkHandle: "@a" },
  { kind: "quadrant", title: "Bad flag", includeDefaultDisclaimer: "yes", watermarkHandle: "@a" },
  {
    kind: "quadrant",
    title: "Bad slide",
    watermarkHandle: "@a",
    slideIndicator: { current: "1", total: 2 },
  },
  {
    kind: "unfair_ranking",
    title: "Bad score",
    watermarkHandle: "@a",
    items: [{ rank: 1, label: "X", score: "high" }],
  },
];

describe("@x-guru/cli ChartSpec persistence", () => {
  it("persists actual template items & axis labels across all 5 chart kinds", async () => {
    const dir = makeDir();
    const results = await Promise.all(
      ALL_FIVE_SPECS.map((spec) =>
        execCliJson(dir, ["chart", "render", "--spec-json", JSON.stringify(spec), "--save"]),
      ),
    );
    for (const [idx, rendered] of results.entries()) {
      const spec = ALL_FIVE_SPECS[idx];
      const mapped = toVisualAssetSpec(parseChartSpec(spec));
      expect(rendered["width"]).toBe(2000);
      expect(mapped.items.length).toBeGreaterThan(0);
      expect(rendered["savedAsset"]).toMatchObject({ specJson: mapped });
    }
    const quadrantMapped = toVisualAssetSpec(parseChartSpec(QUADRANT_SPEC));
    expect(quadrantMapped.axisXLabel).toBe("Slow <-> Fast");
    expect(quadrantMapped.axisYLabel).toBe("Complex <-> Simple");
  });
});

describe("@x-guru/cli ChartSpec validation", () => {
  it("rejects partial or malformed ChartSpec objects cleanly without throwing TypeError", async () => {
    const dir = makeDir();
    for (const bad of INVALID_SPECS) {
      expect(() => parseChartSpec(bad)).toThrow(/Invalid ChartSpec/u);
    }
    const cliErr = await runCli(
      [
        "--data-dir",
        dir,
        "chart",
        "render",
        "--spec-json",
        JSON.stringify({ kind: "quadrant", title: "Partial", watermarkHandle: "@a" }),
      ],
      { now: FIXED_NOW },
    );
    expect(cliErr.exitCode).toBe(1);
    expect(cliErr.stderr).toContain("Invalid ChartSpec");
  });
});

describe("@x-guru/cli lint antipatterns --file & reply cap", () => {
  it("runs antipatterns-only mode for `xguru lint antipatterns --file <path>`", async () => {
    const dir = makeDir();
    const draftPath = join(dir, "anti.txt");
    writeFileSync(draftPath, "Follow me for more! #growth #saas", "utf8");
    const result = await execCliJson(dir, ["lint", "antipatterns", "--file", draftPath]);
    expect(result["stranger"]).toBeUndefined();
    expect(result["failureMuseum"]).toBeDefined();
  });

  it("computes real originalPostsToday in `xguru reply cap` from published posts", async () => {
    const dir = makeDir();
    seedPublishedPosts(dir);
    const cap = await execCliJson(dir, ["reply", "cap"]);
    expect(cap["originalPostsToday"]).toBe(1);
    expect(cap["rateCeilings"]).toMatchObject({ behavioralReplyStatus: "ok" });
  });
});

describe("@x-guru/cli post lineage & series flags", () => {
  it("persists parentPostId, seriesName & seriesPart in `xguru post create`", async () => {
    const dir = makeDir();
    const v1Id = getNestedId(
      await execCliJson(dir, ["post", "create", "--body", "V1 original breakout"]),
      "post",
    );
    const v2 = await execCliJson(dir, [
      "post",
      "create",
      "--body",
      "Read every comment. Here is V2.",
      "--kind",
      "v2",
      "--shape",
      "quadrant_chart",
      "--parent-post-id",
      v1Id,
      "--series-name",
      "20-Post Charts",
      "--series-part",
      "2",
    ]);
    expect(v2["post"]).toMatchObject({
      kind: "v2",
      parentPostId: v1Id,
      seriesName: "20-Post Charts",
      seriesPart: 2,
    });
    const invalidPart = await runCli(
      ["--data-dir", dir, "post", "create", "--body", "Bad part", "--series-part", "0"],
      { now: FIXED_NOW },
    );
    expect(invalidPart.exitCode).toBe(1);
  });
});
