import { existsSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createServerContext } from "../context.js";
import {
  type XguruAgentTool,
  parseAgentChartSpec,
  resolveConfinedChartOutPath,
  toVisualAssetSpec,
} from "./index.js";
import { FIXED_NOW, createTempDirTracker, execTool, getNestedId } from "./test-fixtures.js";

const tempDirs = createTempDirTracker("xguru-agent-lab-chart-");

afterEach(() => {
  tempDirs.cleanup();
});

const ALL_FIVE_CHART_SPECS = [
  {
    kind: "quadrant",
    title: "Developer Databases",
    subtitle: "Mobile Grid",
    watermarkHandle: "@builder",
    includeDefaultDisclaimer: true,
    xAxis: { leftLabel: "Slow", rightLabel: "Fast" },
    yAxis: { topLabel: "Simple", bottomLabel: "Complex" },
    points: [{ id: "sqlite", label: "SQLite WAL", x: 80, y: 85, debatable: true }],
  },
  {
    kind: "unfair_ranking",
    title: "Local Stacks",
    watermarkHandle: "@builder",
    includeDefaultDisclaimer: true,
    items: [{ rank: 1, label: "SQLite WAL", score: 95, debatable: true }],
  },
  {
    kind: "before_after",
    title: "Build Speed",
    watermarkHandle: "@builder",
    includeDefaultDisclaimer: true,
    theme: "porcelain",
    before: { label: "Before", date: "Jan 2025", headline: "40m", points: ["Slow"] },
    after: { label: "After", date: "Dec 2026", headline: "2m", points: ["Fast"] },
    deltaBadge: "-95%",
  },
  {
    kind: "price_breakdown",
    title: "Solo Costs",
    watermarkHandle: "@builder",
    includeDefaultDisclaimer: true,
    totalLabel: "Total",
    totalValue: "$25",
    items: [{ label: "VPS", amount: 25, formattedValue: "$25", highlight: true }],
  },
  {
    kind: "table",
    title: "Modes",
    watermarkHandle: "@builder",
    includeDefaultDisclaimer: true,
    columns: [{ label: "Mode" }, { label: "Calls" }],
    rows: [{ cells: ["Offline", "0"], highlight: true }],
  },
  {
    kind: "field_guide_slide",
    variant: "rule",
    aspectRatio: "4:5",
    eyebrow: "X-GURU / FIELD GUIDE",
    title: "Write Posts First",
    accentPhrase: "before replies",
    watermarkHandle: "@builder",
    includeDefaultDisclaimer: true,
    slideNumber: 2,
    totalSlides: 5,
    ruleNumber: "01",
    visual: {
      kind: "bars",
      bars: [{ label: "Original", valueLabel: "100%", score: 100, accent: true }],
    },
    mistakeBody: "Replying cold first.",
    dataRows: [{ label: "Mutual", value: "4x", highlight: true }],
    fixThesis: "Ship Line 1 first.",
    fixSteps: [{ title: "Draft 5 hooks", detail: "Pick #4 or #5" }],
  },
] as const;

async function assertLabTools(tools: readonly XguruAgentTool[]) {
  expect((await execTool(tools, "xguru_batch_status")).isError).toBe(false);
  expect((await execTool(tools, "xguru_matrix_status", { daysTesting: 14 })).isError).toBe(false);
  expect(
    (
      await execTool(tools, "xguru_diagnose_stall", {
        lockedShape: "list",
        daysSinceStallDetected: 10,
        previousTwoWeekImpressions: 50_000,
        previousTwoWeekFollows: 100,
        currentTwoWeekImpressions: 40_000,
        currentTwoWeekFollows: 30,
      })
    ).isError,
  ).toBe(false);
  expect((await execTool(tools, "xguru_repair_diagnose", { medianViews: 120 })).isError).toBe(
    false,
  );
  expect(
    (
      await execTool(tools, "xguru_health_audit", {
        baselineNonFollowerImpressions: 1000,
        currentNonFollowerImpressions: 150,
        baselineFollowerImpressions: 200,
        currentFollowerImpressions: 190,
        save: true,
      })
    ).parsed["shadowbanReport"],
  ).toMatchObject({ status: "suspected", nonFollowerDropDetected: true });
  expect((await execTool(tools, "xguru_runway_status")).isError).toBe(false);
  expect((await execTool(tools, "xguru_crm_list")).isError).toBe(false);
}

async function assertDailyOpsTools(tools: readonly XguruAgentTool[], postId: string) {
  expect(
    (await execTool(tools, "xguru_daily_ops", { action: "log_daily", followers: 150 })).isError,
  ).toBe(false);
  expect(
    (await execTool(tools, "xguru_daily_ops", { action: "tomorrow_add", line: "Line 1" })).isError,
  ).toBe(false);
  expect(
    (await execTool(tools, "xguru_daily_ops", { action: "anchor_set", anchor: "Walk 30m" }))
      .isError,
  ).toBe(false);
  expect(
    (await execTool(tools, "xguru_daily_ops", { action: "quest_complete", questDay: 1 })).isError,
  ).toBe(false);
  expect(
    (
      await execTool(tools, "xguru_daily_ops", {
        action: "experiment_start",
        repairRowKey: "under_200_views",
        hypothesis: "Shorter Line 1",
        variableChanged: "line_1",
      })
    ).isError,
  ).toBe(false);
  expect(
    (await execTool(tools, "xguru_daily_ops", { action: "experiment_log", postId })).isError,
  ).toBe(false);
  expect((await execTool(tools, "xguru_daily_ops", { action: "experiment_status" })).isError).toBe(
    false,
  );
  expect(
    (await execTool(tools, "xguru_daily_ops", { action: "experiment_log", complete: true }))
      .isError,
  ).toBe(false);
}

describe("Lab & Daily Ops domain tools", () => {
  it("runs batch, matrix, stall, repair, health, runway, crm, and daily ops tools", async () => {
    const ctx = createServerContext({ dataDir: tempDirs.make(), env: {}, now: FIXED_NOW });
    const tools = ctx.getAgent().getTools();
    try {
      const postId = getNestedId(
        (await execTool(tools, "xguru_post_workflow", { action: "create_scratch", body: "Post" }))
          .parsed,
        "post",
      );
      await assertLabTools(tools);
      await assertDailyOpsTools(tools, postId);
      expect(postId.length).toBeGreaterThan(0);
    } finally {
      ctx.close();
    }
  });
});

function setupSymlinkConfinementChecks(dataDir: string) {
  const outsideDir = tempDirs.make("xguru-chart-out-");
  symlinkSync(outsideDir, join(dataDir, "linked-out"));
  const outsideFile = join(outsideDir, "a.png");
  writeFileSync(outsideFile, "x", "utf8");
  symlinkSync(outsideFile, join(dataDir, "linked.png"));
  for (const spec of ALL_FIVE_CHART_SPECS) {
    expect(toVisualAssetSpec(parseAgentChartSpec(spec)).items.length).toBeGreaterThan(0);
  }
  expect(() => resolveConfinedChartOutPath(dataDir, " ")).toThrow(/empty/u);
  expect(() => resolveConfinedChartOutPath(dataDir, "../escape.png")).toThrow(/XGURU_DATA_DIR/u);
  expect(() => resolveConfinedChartOutPath(dataDir, join(dataDir, "linked.png"))).toThrow(
    /symbolic link/u,
  );
  expect(() =>
    resolveConfinedChartOutPath(dataDir, join(dataDir, "linked-out", "sub", "x.png")),
  ).toThrow(/symlink/u);
}

async function runConfinedChartRendering() {
  const dataDir = tempDirs.make();
  setupSymlinkConfinementChecks(dataDir);
  const ctx = createServerContext({ dataDir, env: {}, now: FIXED_NOW });
  const tools = ctx.getAgent().getTools();
  try {
    expect(
      (
        await execTool(tools, "xguru_chart_render", {
          spec: ALL_FIVE_CHART_SPECS[0],
          outPath: "../escape.png",
        })
      ).isError,
    ).toBe(true);
    const safe = await execTool(tools, "xguru_chart_render", {
      spec: ALL_FIVE_CHART_SPECS[4],
      outPath: "charts/modes.png",
      saveAsset: true,
    });
    expect(safe.isError).toBe(false);
    expect(existsSync(join(dataDir, "charts", "modes.png"))).toBe(true);
    const fgRender = await execTool(tools, "xguru_chart_render", {
      spec: ALL_FIVE_CHART_SPECS[5],
      outPath: "charts/field-guide-02.png",
      saveAsset: true,
    });
    expect(existsSync(join(dataDir, "charts", "field-guide-02.png"))).toBe(true);
    expect(
      (await execTool(tools, "xguru_chart_render", { spec: { kind: "quadrant", title: "Bad" } }))
        .isError,
    ).toBe(true);
    return fgRender;
  } finally {
    ctx.close();
  }
}

describe("Chart spec rendering & XGURU_DATA_DIR confinement", () => {
  it("validates all 6 chart kinds, blocks traversal/symlinks, and renders confined PNGs", async () => {
    const fgRender = await runConfinedChartRendering();
    expect(fgRender.isError).toBe(false);
    expect(fgRender.parsed).toMatchObject({ kind: "field_guide_slide", width: 1600, height: 2000 });
  });
});
