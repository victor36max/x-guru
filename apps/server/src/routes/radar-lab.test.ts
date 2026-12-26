import { openDatabase } from "@x-guru/core/db";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createServerRuntime } from "../app.js";
import { jsonReq, readEntityId } from "./test-utils.js";

const cleanups: (() => void)[] = [];

function createTestServer() {
  const dir = mkdtempSync(join(tmpdir(), "xguru-srv-rl-"));
  const dbHandle = openDatabase({ dbPath: join(dir, "xguru.db") });
  const runtime = createServerRuntime({
    dbHandle,
    dataDir: dir,
    env: {},
    now: () => new Date("2026-12-26T12:00:00.000Z"),
    ssePollIntervalMs: 0,
  });
  cleanups.push(() => {
    runtime.close();
    dbHandle.close();
    rmSync(dir, { recursive: true, force: true });
  });
  return runtime;
}

afterEach(() => {
  while (cleanups.length > 0) {
    cleanups.pop()?.();
  }
});

describe("Radar replies & critic triage (/api/radar)", () => {
  it("tracks reply cap, lints replies, logs human replies, and classifies critics", async () => {
    const { app } = createTestServer();
    expect((await app.request("/api/radar/replies/cap")).status).toBe(200);
    expect(
      (
        await app.request(
          jsonReq("/api/radar/replies/lint", "POST", { text: "Cut latency 40% in 6 months." }),
        )
      ).status,
    ).toBe(200);
    const replyBody = {
      targetHandle: "@max",
      replyBody: "What are you building?",
      scaffoldUsed: "question",
      isMutual: true,
    };
    await expect(
      (await app.request(jsonReq("/api/radar/replies/log", "POST", replyBody))).json(),
    ).resolves.toMatchObject({ dailyCount: 1, capStatus: "ok" });
    await expect(
      (
        await app.request(
          jsonReq("/api/radar/replies/log", "POST", {
            targetHandle: "@precise_critic",
            replyBody: "[V2 Backlog] Missing Germany.",
            criticTriageBucket: "precise",
          }),
        )
      ).json(),
    ).resolves.toMatchObject({ dailyCount: 1, capStatus: "ok", crmContact: null });
    await expect((await app.request("/api/radar/replies")).json()).resolves.toMatchObject({
      count: 1,
      capStatus: "ok",
      pace: { status: "too_fast" },
    });
    expect(
      (
        await app.request(
          jsonReq("/api/radar/triage/classify", "POST", { commentText: "You forgot Germany." }),
        )
      ).status,
    ).toBe(200);
    expect((await app.request("/api/radar/triage")).status).toBe(200);
  });
});

describe("Radar quote coach & Audience CRM (/api/radar)", () => {
  it("runs moving-train quote coach and manages CRM regulars + zero-pitch DM", async () => {
    const { app } = createTestServer();
    const quoteBody = {
      quoteText: "No, SQLite handles 10K reads/s.",
      quotePostUrl: "https://x.com/a/status/1",
    };
    expect((await app.request(jsonReq("/api/radar/quote-coach", "POST", quoteBody))).status).toBe(
      200,
    );
    expect(
      (
        await app.request(
          jsonReq("/api/radar/crm", "PUT", {
            handle: "@max",
            isMutual: true,
            isDailyReplyTarget: true,
          }),
        )
      ).status,
    ).toBe(200);
    await expect((await app.request("/api/radar/crm")).json()).resolves.toMatchObject({
      dailyTargets: [{ handle: "max" }],
      allContacts: [{ handle: "max" }],
    });
    expect((await app.request("/api/radar/crm/max/zero-pitch-dm", { method: "POST" })).status).toBe(
      200,
    );
    const createdQuoteId = await readEntityId(
      await app.request(
        jsonReq("/api/posts", "POST", {
          kind: "quote",
          body: "No, SQLite handles 10K reads/s.",
          deliberateOmission: "WAL mode needs single-writer discipline.",
        }),
      ),
      "post",
    );
    await expect(
      (
        await app.request(jsonReq(`/api/posts/${createdQuoteId}/mark-published`, "POST", {}))
      ).json(),
    ).resolves.toMatchObject({
      post: { id: createdQuoteId, status: "published", kind: "quote" },
    });
    expect(
      (await app.request("/api/posts/missing-id/mark-published", { method: "POST" })).status,
    ).toBe(404);
  });
});

describe("Lab batches, repair, and experiments (/api/lab)", () => {
  it("serves Batch-of-30 analytics, 8-row repair table, and 1-variable experiment lifecycle", async () => {
    const { app } = createTestServer();
    expect((await app.request("/api/lab/batches")).status).toBe(200);
    expect((await app.request("/api/lab/repair")).status).toBe(200);
    expect(
      (await app.request(jsonReq("/api/lab/repair/diagnose", "POST", { medianViews: 95 }))).status,
    ).toBe(200);
    const expBody = {
      repairRowKey: "under_200_views",
      hypothesis: "Shorter line 1",
      variableChanged: "hook",
    };
    const expId = await readEntityId(
      await app.request(jsonReq("/api/lab/experiments", "POST", expBody)),
      "experiment",
    );
    expect(
      (await app.request(jsonReq(`/api/lab/experiments/${expId}/posts`, "POST", { postId: "p-1" })))
        .status,
    ).toBe(200);
    expect(
      (
        await app.request(
          jsonReq(`/api/lab/experiments/${expId}/complete`, "POST", { afterMedian: 600 }),
        )
      ).status,
    ).toBe(200);
  });
});

describe("Lab stall diagnosis & 3x10 topic-shape matrix (/api/lab)", () => {
  it("evaluates stall diagnosis and Cover-the-Topics winning shape detection", async () => {
    const { app, ctx } = createTestServer();
    const stallBody = {
      lockedShape: "list",
      daysSinceStallDetected: 10,
      previousTwoWeekImpressions: 200_000,
      previousTwoWeekFollows: 200,
      currentTwoWeekImpressions: 200_000,
      currentTwoWeekFollows: 80,
      newTopicTests: [
        { topic: "T1", postCount: 3, medianViews: 100, succeeded: false },
        { topic: "T2", postCount: 3, medianViews: 90, succeeded: false },
        { topic: "T3", postCount: 3, medianViews: 85, succeeded: false },
      ],
    };
    await expect(
      (await app.request(jsonReq("/api/lab/stall-diagnosis", "POST", stallBody))).json(),
    ).resolves.toMatchObject({ state: "change_shape", canChangeShape: true });

    const topics = ctx
      .getDb()
      .repos.profile.setTopicPillars([{ slot: 1, label: "SQLite", category: "money" }]);
    const p1 = ctx.getDb().repos.posts.createScratchPost({
      topicPillarId: topics[0]?.id,
      shape: "list",
      body: "List 1",
    });
    ctx.getDb().repos.posts.publishPost(p1.id);
    ctx.getDb().repos.posts.updatePostMetrics(p1.id, { views: 5000 });
    expect((await app.request("/api/lab/matrix?daysTesting=5")).status).toBe(200);

    const matrixBody = {
      topics: ["SQLite", "Tools"],
      posts: [
        { id: "1", topic: "SQLite", shape: "list", views: 9000 },
        { id: "2", topic: "Tools", shape: "list", views: 8000 },
        { id: "3", topic: "SQLite", shape: "list", views: 7000 },
        { id: "4", topic: "Tools", shape: "table", views: 4000 },
        { id: "5", topic: "SQLite", shape: "ranking", views: 3000 },
      ],
    };
    await expect(
      (await app.request(jsonReq("/api/lab/matrix/evaluate", "POST", matrixBody))).json(),
    ).resolves.toMatchObject({ winner: { status: "winner_found", winningShape: "list" } });
  });
});

describe("Lab health audits & off-platform conversions (/api/lab)", () => {
  it("saves 5-number health audits and off-platform conversion entries", async () => {
    const { app } = createTestServer();
    const healthBody = {
      medianViewsPerPost: 800,
      engagementRatePct: 1.2,
      nonFollowerRepliesPresent: true,
    };
    expect((await app.request(jsonReq("/api/lab/health", "POST", healthBody))).status).toBe(201);
    expect((await app.request("/api/lab/health")).status).toBe(200);
    const convBody = { destinationUrl: "https://example.com/product", clicks: 25, signups: 3 };
    expect((await app.request(jsonReq("/api/lab/conversions", "POST", convBody))).status).toBe(201);
    expect((await app.request("/api/lab/conversions")).status).toBe(200);
  });
});
