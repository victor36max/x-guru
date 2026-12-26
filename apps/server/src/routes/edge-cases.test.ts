import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createServerRuntime } from "../app.js";
import { jsonReq } from "./test-utils.js";

const cleanups: (() => void)[] = [];

function createLazyRuntime() {
  const dir = mkdtempSync(join(tmpdir(), "xguru-srv-lazy-"));
  const rt = createServerRuntime({ dataDir: dir, env: {}, ssePollIntervalMs: 0 });
  cleanups.push(() => {
    rt.close();
    rmSync(dir, { recursive: true, force: true });
  });
  return rt;
}

afterEach(() => {
  while (cleanups.length > 0) {
    cleanups.pop()?.();
  }
});

describe("Lazy DB initialization & vault/today validation", () => {
  it("opens SQLite lazily via dataDir and validates vault & sprint inputs", async () => {
    const rt = createLazyRuntime();
    expect((await rt.app.request("/api/vault/interviews")).status).toBe(200);
    expect((await rt.app.request("/api/vault/intros")).status).toBe(200);
    expect((await rt.app.request("/api/vault/stories/missing", { method: "DELETE" })).status).toBe(
      404,
    );
    expect(
      (
        await rt.app.request(
          jsonReq("/api/vault/interviews/missing/turns", "POST", { role: "bot", rawText: "x" }),
        )
      ).status,
    ).toBe(400);

    const slots = {
      readAndSaveDone: true,
      writeTwoPostsDone: true,
      quoteClimbingDone: false,
      answerAndFiveRepliesDone: true,
      dailyLogDone: true,
      tomorrowThreeLinesDone: true,
    };
    expect(
      (
        await rt.app.request(
          jsonReq("/api/today/sprint", "PATCH", {
            followersSnapshot: null,
            tomorrowThreeLinesJson: ["L1"],
            slotsJson: slots,
          }),
        )
      ).status,
    ).toBe(200);
    expect(
      (await rt.app.request(jsonReq("/api/today/quest/bad", "PATCH", { status: "completed" })))
        .status,
    ).toBe(400);
  });
});

describe("Profile & posts validation branches", () => {
  it("handles null JSON configs and rejects invalid filter & hook payloads", async () => {
    const rt = createLazyRuntime();
    expect(
      (await rt.app.request(jsonReq("/api/profile", "PATCH", { byokLlmConfigJson: null }))).status,
    ).toBe(200);
    expect(
      (await rt.app.request(jsonReq("/api/profile", "PATCH", { availabilityWindowsJson: "bad" })))
        .status,
    ).toBe(400);
    expect(
      (await rt.app.request(jsonReq("/api/profile/topics", "PUT", { topics: "bad" }))).status,
    ).toBe(400);
    expect(
      (await rt.app.request(jsonReq("/api/posts/missing/hooks", "PUT", { candidates: "bad" })))
        .status,
    ).toBe(400);
    expect(
      (await rt.app.request(jsonReq("/api/posts", "POST", { seriesPart: null, body: "Plain" })))
        .status,
    ).toBe(201);
    expect((await rt.app.request("/api/posts?status=bad")).status).toBe(400);
    expect((await rt.app.request("/api/posts?batchNumber=1")).status).toBe(200);
  });
});

describe("Studio BYOK fallback & lab dual-engine batches", () => {
  it("handles bad provider, unconfigured BYOK prompt, growth flags, and dual-engine batches", async () => {
    const rt = createLazyRuntime();
    expect(
      (
        await rt.app.request(
          jsonReq("/api/studio/bilingual/clean", "POST", {
            rawText: "hi",
            useByok: true,
            provider: "bad",
          }),
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await rt.app.request(
          jsonReq("/api/studio/prompts/finding_argument", "POST", { executeWithByok: true }),
        )
      ).status,
    ).toBe(200);

    const healthBody = {
      profileVisitsWeekly: 100,
      profileVisitsGrowing: true,
      newFollowersWeekly: 10,
      followersRisingWeekly: true,
      ageAndCountryEligible: false,
    };
    expect((await rt.app.request(jsonReq("/api/lab/health", "POST", healthBody))).status).toBe(201);
    const p1 = rt.ctx.getDb().repos.posts.createScratchPost({ kind: "intro", body: "Intro" });
    rt.ctx.getDb().repos.posts.publishPost(p1.id);
    const p2 = rt.ctx
      .getDb()
      .repos.posts.createScratchPost({ kind: "original", shape: "list", body: "List" });
    rt.ctx.getDb().repos.posts.publishPost(p2.id);
    expect((await rt.app.request("/api/lab/batches")).status).toBe(200);
  });
});

describe("Studio tools & profile BYOK baseUrl validation", () => {
  it("covers hooks/sendability/multiply defaults and valid/invalid profile BYOK config", async () => {
    const rt = createLazyRuntime();
    const okCfg = {
      provider: "openai",
      model: "gpt-4o-mini",
      baseUrl: "https://api.openai.com/v1",
    };
    expect(
      (await rt.app.request(jsonReq("/api/profile", "PATCH", { byokLlmConfigJson: okCfg }))).status,
    ).toBe(200);
    expect(
      (
        await rt.app.request(
          jsonReq("/api/profile", "PATCH", {
            byokLlmConfigJson: { provider: "unknown", model: "x" },
          }),
        )
      ).status,
    ).toBe(400);
    expect(
      (await rt.app.request(jsonReq("/api/studio/hooks/check", "POST", { line1: "Short hook" })))
        .status,
    ).toBe(200);
    expect(
      (
        await rt.app.request(
          jsonReq("/api/studio/sendability", "POST", {
            recipient: "a nurse",
            reason: "she works 12-hour night shifts",
          }),
        )
      ).status,
    ).toBe(200);
    expect((await rt.app.request(jsonReq("/api/studio/multiply", "POST", {}))).status).toBe(400);
    const p = rt.ctx
      .getDb()
      .repos.posts.createScratchPost({ shape: "list", body: "SQLite WAL\nSimple notes." });
    expect(
      (await rt.app.request(jsonReq("/api/studio/multiply", "POST", { sourcePostId: p.id })))
        .status,
    ).toBe(200);
  });
});

describe("Visual assets validation & lab defaults", () => {
  it("validates visual asset specs and covers stall/matrix empty defaults", async () => {
    const rt = createLazyRuntime();
    const bad1 = { templateType: "table", title: "B", watermarkHandle: "@d", specJson: "bad" };
    const bad2 = {
      templateType: "table",
      title: "B2",
      watermarkHandle: "@d",
      specJson: { items: "bad" },
    };
    const okSpec = {
      templateType: "table",
      title: "Costs",
      watermarkHandle: "@demo",
      specJson: { subtitle: "2026", items: ["x", { col: "AWS", cost: 480, note: null }] },
    };
    expect((await rt.app.request(jsonReq("/api/studio/visual-assets", "POST", bad1))).status).toBe(
      400,
    );
    expect((await rt.app.request(jsonReq("/api/studio/visual-assets", "POST", bad2))).status).toBe(
      400,
    );
    expect(
      (await rt.app.request(jsonReq("/api/studio/visual-assets/missing", "PATCH", { title: "X" })))
        .status,
    ).toBe(404);
    expect(
      (await rt.app.request(jsonReq("/api/studio/visual-assets", "POST", okSpec))).status,
    ).toBe(201);
    expect(
      (await rt.app.request(jsonReq("/api/lab/stall-diagnosis", "POST", { lockedShape: "table" })))
        .status,
    ).toBe(200);
    expect((await rt.app.request(jsonReq("/api/lab/matrix/evaluate", "POST", {}))).status).toBe(
      200,
    );
    const mixed = {
      topics: ["A"],
      posts: ["bad", { id: "1", topic: "A", shape: "list", views: 100 }],
    };
    expect((await rt.app.request(jsonReq("/api/lab/matrix/evaluate", "POST", mixed))).status).toBe(
      200,
    );
  });
});
