import { openDatabase } from "@x-guru/core/db";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createServerRuntime } from "../app.js";
import { jsonReq, readEntityId } from "./test-utils.js";

const cleanups: (() => void)[] = [];

function createTestServer() {
  const dir = mkdtempSync(join(tmpdir(), "xguru-srv-ws-"));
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

describe("Profile routes (/api/profile)", () => {
  it("exposes onboarding readiness, updates profile, and sets topic pillars", async () => {
    const { app } = createTestServer();
    const initialRes = await app.request("/api/profile");
    expect(initialRes.status).toBe(200);
    await expect(initialRes.json()).resolves.toMatchObject({
      profile: { xApiEnabled: true },
      xApiConfigured: false,
      hasSyncedProfile: false,
      lastXSyncAt: null,
      stageTier: "stage_0_foundation",
      syncStats: {
        recentPostsCount: 0,
        rollingMedianViews: 0,
        sfAudit: { total: 0, strangerCount: 0, friendCount: 0, strangerRatio: 0 },
      },
    });
    const patch = await app.request(
      jsonReq("/api/profile", "PATCH", {
        handle: "demo_builder",
        planTier: "premium_plus",
        followerCount: 240,
      }),
    );
    await expect(patch.json()).resolves.toMatchObject({ profile: { handle: "demo_builder" } });
    await expect((await app.request("/api/profile")).json()).resolves.toMatchObject({
      stageTier: "stage_1_signal",
    });
    const topics = [
      { slot: 1, label: "Local-first", category: "money" },
      { slot: 2, label: "Building", category: "love" },
    ];
    expect((await app.request(jsonReq("/api/profile/topics", "PUT", { topics }))).status).toBe(200);
  });
});

describe("Profile credentials partial merge (/api/profile/credentials)", () => {
  it("preserves existing sibling credentials across partial PUT updates", async () => {
    const { app } = createTestServer();
    await app.request(
      jsonReq("/api/profile/credentials", "PUT", {
        xapi: { bearerToken: "secret-1234" },
        byok: { grokApiKey: "xai-1111" },
      }),
    );
    const partialCreds = await app.request(
      jsonReq("/api/profile/credentials", "PUT", {
        xapi: { oauthAccessToken: "oauth-5678" },
        byok: { claudeApiKey: "ant-2222" },
      }),
    );
    await expect(partialCreds.json()).resolves.toMatchObject({
      credentials: {
        maskedBearerToken: "••••1234",
        maskedUserToken: "••••5678",
        byokProvidersConfigured: ["grok", "claude"],
      },
    });
  });
});

function seedTodayActivity(runtime: ReturnType<typeof createTestServer>) {
  const db = runtime.ctx.getDb();
  const post = db.repos.posts.createScratchPost({
    body: "Series Part 1: why WAL mode fixed our multi-process lock.",
    shape: "list",
    seriesName: "Local-First Series",
  });
  db.repos.posts.recordFiveChecksGate(
    post.id,
    {
      strangerLegible: true,
      stopForLineOne: true,
      clearSendability: true,
      onlyIKnowDetail: true,
      stayAndAnswerTwoHours: true,
    },
    true,
  );
  db.repos.posts.publishPost(post.id, { publishedAt: "2026-12-26T11:30:00.000Z" });
  db.repos.engagement.logReply({
    targetHandle: "peer_builder",
    replyBody: "What are you building this week?",
    repliedAt: "2026-12-26T11:59:50.000Z",
  });
  return post.id;
}

describe("Today routes (/api/today)", () => {
  it("tracks 60-min sprint, daily log, tomorrow lines, quest progress, and enriched telemetry", async () => {
    const runtime = createTestServer();
    const { app } = runtime;
    const postId = seedTodayActivity(runtime);
    const todayRes = await app.request("/api/today");
    expect(todayRes.status).toBe(200);
    await expect(todayRes.json()).resolves.toMatchObject({
      replyPace: { cap: { count: 1, status: "ok" }, pace: { status: "too_fast" } },
      recentPosts: [{ id: postId, shape: "list", seriesName: "Local-First Series" }],
      monthFocus: { totalPostsInWindow: 1, seriesPostsInWindow: 1, topShape: "list" },
    });
    const sprintPatch = {
      block1Completed: true,
      followersSnapshot: 88,
      bestPostId: postId,
      oneStrangeThing: "List post earned 5 bookmarks with 90 views.",
    };
    expect((await app.request(jsonReq("/api/today/sprint", "PATCH", sprintPatch))).status).toBe(
      200,
    );
    expect(
      (await app.request(jsonReq("/api/today/tomorrow-lines", "POST", { line: "Deleted 4." })))
        .status,
    ).toBe(201);
    expect((await app.request("/api/today/quest")).status).toBe(200);
    expect(
      (await app.request(jsonReq("/api/today/quest/1", "PATCH", { status: "completed" }))).status,
    ).toBe(200);
  });
});

describe("Today reply pace mute filter (/api/today)", () => {
  it("excludes muted critic triage rows from reply cap and pace checks", async () => {
    const runtime = createTestServer();
    const { app } = runtime;
    const db = runtime.ctx.getDb();
    db.repos.engagement.logReply({
      targetHandle: "troll_account",
      replyBody: "muted critic",
      criticTriageBucket: "mute",
      repliedAt: "2026-12-26T11:59:55.000Z",
    });
    const todayRes = await app.request("/api/today");
    expect(todayRes.status).toBe(200);
    await expect(todayRes.json()).resolves.toMatchObject({
      replyPace: {
        cap: { count: 0, status: "ok" },
        pace: { status: "ok", repliesInWindow: 0 },
      },
    });
  });
});

describe("Studio core routes (/api/studio)", () => {
  it("runs lint, starters, bilingual cleaner, V2 miner, and prompts", async () => {
    const { app } = createTestServer();
    expect(
      (await app.request(jsonReq("/api/studio/lint", "POST", { text: "I paid $400 for a desk." })))
        .status,
    ).toBe(200);
    const startersRes = await app.request("/api/studio/starters?category=from_your_life");
    expect(startersRes.status).toBe(200);
    await expect(startersRes.text()).resolves.toContain('"from_your_life"');

    await expect(
      (
        await app.request(
          jsonReq("/api/studio/bilingual/clean", "POST", { rawText: "i paid $400 #growth 🚀" }),
        )
      ).json(),
    ).resolves.toMatchObject({ mode: "deterministic_offline" });
    await expect(
      (
        await app.request(
          jsonReq("/api/studio/v2/mine", "POST", {
            comments: ["You forgot Poland!", "This is wrong because rent is 2x."],
          }),
        )
      ).json(),
    ).resolves.toMatchObject({ youForgotCount: 1, thisIsWrongCount: 1 });
    expect(
      (
        await app.request(
          jsonReq("/api/studio/prompts/life_interview", "POST", { starterQuestionIndex: 1 }),
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await app.request(
          jsonReq("/api/studio/prompts/attacking_hook", "POST", { firstLine: "Big news" }),
        )
      ).status,
    ).toBe(200);
  });
});

describe("Studio deterministic offline routes (/api/studio)", () => {
  it("keeps bilingual cleaner and prompts deterministic offline with zero network calls", async () => {
    const { app } = createTestServer();
    const cleanRes = await app.request(
      jsonReq("/api/studio/bilingual/clean", "POST", { rawText: "rough draft #tag" }),
    );
    expect(cleanRes.status).toBe(200);
    await expect(cleanRes.json()).resolves.toMatchObject({
      mode: "deterministic_offline",
      cleanedText: "Rough draft",
    });
    const promptRes = await app.request(jsonReq("/api/studio/prompts/reading_numbers", "POST", {}));
    expect(promptRes.status).toBe(200);
    const promptText = await promptRes.text();
    expect(promptText).toContain('"pack"');
    expect(promptText).not.toContain('"completion"');
  });
});

describe("Vault interviews & stories (/api/vault)", () => {
  it("manages interviews and story bank CRUD including updateStory", async () => {
    const { app } = createTestServer();
    const ivId = await readEntityId(
      await app.request(jsonReq("/api/vault/interviews", "POST", { title: "Session 1" })),
      "session",
    );
    expect(
      (
        await app.request(
          jsonReq(`/api/vault/interviews/${ivId}/turns`, "POST", {
            role: "creator",
            rawText: "Quit in 2024",
          }),
        )
      ).status,
    ).toBe(200);
    expect(
      (await app.request(`/api/vault/interviews/${ivId}/complete`, { method: "POST" })).status,
    ).toBe(200);
    const stId = await readEntityId(
      await app.request(
        jsonReq("/api/vault/stories", "POST", {
          title: "WAL",
          rawNote: "n",
          sharpDetail: "5s timeout",
          onlyIKnowFact: "2 worktrees",
        }),
      ),
      "story",
    );
    await expect(
      (
        await app.request(
          jsonReq(`/api/vault/stories/${stId}`, "PATCH", { sharpDetail: "5000ms busy_timeout" }),
        )
      ).json(),
    ).resolves.toMatchObject({ story: { sharpDetail: "5000ms busy_timeout" } });
    expect((await app.request("/api/vault/stories")).status).toBe(200);
    expect((await app.request(`/api/vault/stories/${stId}`, { method: "DELETE" })).status).toBe(
      200,
    );
  });
});
