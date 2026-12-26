import { existsSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  cleanupTempDir,
  createLinkedMcpClient,
  createTempDir,
  getArrayLength,
  getNestedId,
  seedPublishedPost,
} from "./test-helpers.js";

const cleanups: (() => void)[] = [];

function makeDir(): string {
  const dir = createTempDir("xguru-mcp-lab-");
  cleanups.push(() => {
    cleanupTempDir(dir);
  });
  return dir;
}

afterEach(() => {
  while (cleanups.length > 0) {
    cleanups.pop()?.();
  }
});

describe("@x-guru/mcp quote coach & reply/CRM tools", () => {
  it("executes quote coach, CRM, reply log, cap, lint & triage", async () => {
    const harness = await createLinkedMcpClient(makeDir());
    try {
      const quote = await harness.callTool("xguru_quote_coach", {
        quoteText: "Stealth mode is procrastination.",
        sourceAgeMinutes: 20,
        quotePostUrl: "https://x.com/u/status/42",
      });
      expect(quote.data["intentUrl"]).toContain("x.com/intent/tweet");
      await harness.callTool("xguru_reply_tools", {
        action: "crm_upsert",
        targetHandle: "@bob_indie",
        isMutual: true,
        isDailyReplyTarget: true,
      });
      await harness.callTool("xguru_reply_tools", {
        action: "crm_zero_pitch_dm",
        targetHandle: "bob_indie",
      });
      const logged = await harness.callTool("xguru_reply_tools", {
        action: "log_reply",
        targetHandle: "bob_indie",
        text: "How long did 10 users take?",
        scaffoldUsed: "question",
        targetXPostId: "555",
      });
      expect(logged.data["dailyCount"]).toBe(1);
      expect((await harness.callTool("xguru_reply_tools", { action: "cap" })).data["count"]).toBe(
        1,
      );
      expect(
        (await harness.callTool("xguru_reply_tools", { action: "lint", text: "Thanks!" })).data[
          "lint"
        ],
      ).toMatchObject({ passed: false });
      expect(
        (await harness.callTool("xguru_reply_tools", { action: "triage", text: "Haha fair" }))
          .isError,
      ).toBe(false);
      expect(getArrayLength((await harness.callTool("xguru_crm_list")).data, "dailyTargets")).toBe(
        1,
      );
    } finally {
      await harness.close();
    }
  });
});

describe("@x-guru/mcp post gate, spacing & chart render", () => {
  it("runs 5-check gate, spacing queue & 2000x2000 PNG chart render", async () => {
    const dir = makeDir();
    const harness = await createLinkedMcpClient(dir);
    try {
      const postId = getNestedId(
        (
          await harness.callTool("xguru_post_workflow", {
            action: "create_scratch",
            body: "Ship in 24h.",
          })
        ).data,
        "post",
      );
      const gated = await harness.callTool("xguru_post_workflow", {
        action: "five_checks_gate",
        postId,
        strangerLegible: true,
        stopForLineOne: true,
        clearSendability: true,
        onlyIKnowDetail: true,
        stayAndAnswerTwoHours: true,
        readAloudConfirmed: true,
      });
      expect(gated.data["offlinePack"]).toBeDefined();
      expect(
        (await harness.callTool("xguru_post_workflow", { action: "queue_spacing", postId }))
          .isError,
      ).toBe(false);
      const chartOut = join(dir, "mcp-chart.png");
      const chart = await harness.callTool("xguru_chart_render", {
        outPath: chartOut,
        postId,
        saveAsset: true,
        spec: {
          kind: "unfair_ranking",
          title: "Local-First Stacks",
          watermarkHandle: "@builder",
          includeDefaultDisclaimer: true,
          items: [{ rank: 1, label: "SQLite WAL", score: 95, debatable: true }],
        },
      });
      expect(chart.data["width"]).toBe(2000);
      expect(existsSync(chartOut)).toBe(true);
    } finally {
      await harness.close();
    }
  });
});

describe("@x-guru/mcp daily ops & experiments", () => {
  it("runs daily log, tomorrow, anchor, quest & experiment lifecycle", async () => {
    const dir = makeDir();
    const pubId = seedPublishedPost(dir);
    const harness = await createLinkedMcpClient(dir);
    try {
      await harness.callTool("xguru_daily_ops", { action: "log_daily", followers: 90 });
      await harness.callTool("xguru_daily_ops", {
        action: "tomorrow_add",
        line: "Ship before noon",
      });
      await harness.callTool("xguru_daily_ops", { action: "anchor_set", anchor: "Evening run" });
      await harness.callTool("xguru_daily_ops", { action: "quest_complete", questDay: 1 });
      await harness.callTool("xguru_daily_ops", {
        action: "experiment_start",
        repairRowKey: "under_200_views",
        hypothesis: "Concrete numbers",
        variableChanged: "Line 1 opener",
      });
      await harness.callTool("xguru_daily_ops", { action: "experiment_log", postId: pubId });
      expect(
        (await harness.callTool("xguru_daily_ops", { action: "experiment_status" })).data["active"],
      ).toMatchObject({ postsCounted: 1 });
      await harness.callTool("xguru_daily_ops", {
        action: "experiment_log",
        complete: true,
        afterMedian: 420,
      });
      expect((await harness.callTool("xguru_runway_status")).isError).toBe(false);
    } finally {
      await harness.close();
    }
  });
});

describe("@x-guru/mcp lab diagnostics & health audits", () => {
  it("runs S/F audit, profile audit, batch, matrix, stall, repair & health audit", async () => {
    const dir = makeDir();
    seedPublishedPost(dir);
    const harness = await createLinkedMcpClient(dir);
    try {
      expect((await harness.callTool("xguru_audit_sf")).isError).toBe(false);
      expect((await harness.callTool("xguru_audit_sf", { texts: ["Custom 42"] })).isError).toBe(
        false,
      );
      expect((await harness.callTool("xguru_profile_audit")).isError).toBe(false);
      expect((await harness.callTool("xguru_batch_status")).data["totalPublished"]).toBe(1);
      expect((await harness.callTool("xguru_batch_status", { batchNumber: 1 })).isError).toBe(
        false,
      );
      expect((await harness.callTool("xguru_matrix_status", { daysTesting: 7 })).isError).toBe(
        false,
      );
      const stall = await harness.callTool("xguru_diagnose_stall", {
        lockedShape: "list",
        daysSinceStallDetected: 8,
        previousTwoWeekImpressions: 10000,
        previousTwoWeekFollows: 50,
        currentTwoWeekImpressions: 10000,
        currentTwoWeekFollows: 20,
      });
      expect(stall.isError).toBe(false);
      expect((await harness.callTool("xguru_repair_diagnose", { medianViews: 120 })).isError).toBe(
        false,
      );
      expect(
        (await harness.callTool("xguru_health_audit", { save: true })).data["saved"],
      ).not.toBeNull();
    } finally {
      await harness.close();
    }
  });
});

describe("@x-guru/mcp structured error responses", () => {
  it("returns isError=true on invalid tool inputs without throwing", async () => {
    const harness = await createLinkedMcpClient(makeDir());
    try {
      const badCalls = await Promise.all([
        harness.callTool("xguru_chart_render", { spec: { kind: "nope" } }),
        harness.callTool("xguru_stories", { action: "add" }),
        harness.callTool("xguru_intro", { action: "create" }),
        harness.callTool("xguru_interview", { action: "append_turn" }),
        harness.callTool("xguru_interview", { action: "complete" }),
        harness.callTool("xguru_multiply_idea", {}),
        harness.callTool("xguru_reply_tools", { action: "log_reply" }),
        harness.callTool("xguru_reply_tools", { action: "log_reply", targetHandle: "a" }),
        harness.callTool("xguru_post_workflow", { action: "create_scratch" }),
        harness.callTool("xguru_post_workflow", { action: "five_checks_gate" }),
        harness.callTool("xguru_daily_ops", { action: "tomorrow_add" }),
        harness.callTool("xguru_daily_ops", { action: "anchor_set" }),
        harness.callTool("xguru_daily_ops", { action: "quest_complete" }),
        harness.callTool("xguru_daily_ops", { action: "experiment_start" }),
        harness.callTool("xguru_daily_ops", { action: "experiment_log" }),
      ]);
      for (const res of badCalls) {
        expect(res.isError).toBe(true);
      }
    } finally {
      await harness.close();
    }
  });
});
