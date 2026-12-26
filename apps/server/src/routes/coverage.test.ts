import { openDatabase } from "@x-guru/core/db";
import { saveLocalCredentials } from "@x-guru/core/xapi";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createServerRuntime } from "../app.js";
import { decodeChunk, jsonReq, readEntityId } from "./test-utils.js";

const cleanups: (() => void)[] = [];

function createTestServer(fetchFn?: typeof fetch) {
  const dir = mkdtempSync(join(tmpdir(), "xguru-srv-cov-"));
  const dbHandle = openDatabase({ dbPath: join(dir, "xguru.db") });
  const runtime = createServerRuntime({
    dbHandle,
    dataDir: dir,
    env: {},
    fetchFn,
    now: () => new Date("2026-12-26T12:00:00.000Z"),
    ssePollIntervalMs: 0,
  });
  cleanups.push(() => {
    runtime.close();
    dbHandle.close();
    rmSync(dir, { recursive: true, force: true });
  });
  return { ...runtime, dbHandle, dir };
}

afterEach(() => {
  while (cleanups.length > 0) {
    cleanups.pop()?.();
  }
});

describe("Posts CRUD, hooks, and 404s", () => {
  it("lists posts, returns detail diagnostics, updates, manages hooks, and deletes", async () => {
    const { app } = createTestServer();
    const createBody = {
      kind: "original",
      shape: "list",
      hookArchetype: "confession",
      body: "Broke prod at 2am with 1 bad migration.",
    };
    const id = await readEntityId(
      await app.request(jsonReq("/api/posts", "POST", createBody)),
      "post",
    );
    expect((await app.request("/api/posts?status=scratch_24h")).status).toBe(200);
    expect((await app.request("/api/posts/expired-scratch")).status).toBe(200);
    expect((await app.request("/api/posts/self-quote-due")).status).toBe(200);
    expect((await app.request("/api/posts/resurrection")).status).toBe(200);
    await expect((await app.request(`/api/posts/${id}`)).json()).resolves.toMatchObject({
      diagnostics: { stranger: { grade: "S" } },
    });
    expect(
      (
        await app.request(
          jsonReq(`/api/posts/${id}`, "PATCH", {
            body: "Updated $99",
            sfGrade: "S",
            status: "scratch_24h",
          }),
        )
      ).status,
    ).toBe(200);
    const hooks = [
      { slot: 1, text: "Hook 1", archetype: "confession" },
      { slot: 2, text: "Hook 2", selected: true },
    ];
    expect(
      (await app.request(jsonReq(`/api/posts/${id}/hooks`, "PUT", { candidates: hooks }))).status,
    ).toBe(200);
    expect((await app.request(`/api/posts/${id}/hooks/1/select`, { method: "POST" })).status).toBe(
      200,
    );
    expect((await app.request(`/api/posts/${id}/hooks/9/select`, { method: "POST" })).status).toBe(
      400,
    );
    expect((await app.request(`/api/posts/${id}`, { method: "DELETE" })).status).toBe(200);
    expect((await app.request(`/api/posts/${id}`)).status).toBe(404);
    expect((await app.request(`/api/posts/${id}`, { method: "DELETE" })).status).toBe(404);
  });
});

describe("Profile JSON configs & V2 comment mine persistence", () => {
  it("validates profile JSON fields and persists V2 comment mines", async () => {
    const { app, dbHandle } = createTestServer();
    const profBody = {
      currentStage: "1k_10k",
      byokLlmConfigJson: { provider: "grok", model: "grok-3-mini" },
      availabilityWindowsJson: [{ label: "AM", startTime: "08:00", durationMinutes: 120 }],
    };
    expect((await app.request(jsonReq("/api/profile", "PATCH", profBody))).status).toBe(200);
    expect(
      (await app.request(jsonReq("/api/profile", "PATCH", { planTier: "invalid_tier" }))).status,
    ).toBe(400);
    expect(
      (await app.request(jsonReq("/api/profile", "PATCH", { byokLlmConfigJson: "bad" }))).status,
    ).toBe(400);
    const post = dbHandle.repos.posts.createScratchPost({ body: "Coffee V1" });
    const mineBody = {
      sourcePostId: post.id,
      persist: true,
      comments: [{ authorHandle: "u1", text: "You forgot Italy!" }],
    };
    expect((await app.request(jsonReq("/api/studio/v2/mine", "POST", mineBody))).status).toBe(200);
    expect(dbHandle.repos.posts.listCommentMines(post.id)).toHaveLength(1);
  });
});

describe("Studio BYOK prompts & starters validation", () => {
  it("executes BYOK prompts and bilingual cleaner and validates starter categories", async () => {
    const fetchSpy = vi.fn<typeof fetch>(() =>
      Promise.resolve(
        new Response(JSON.stringify({ choices: [{ message: { content: "10 blunt reasons." } }] }), {
          status: 200,
        }),
      ),
    );
    const { app, dir } = createTestServer(fetchSpy);
    saveLocalCredentials({ byok: { grokApiKey: "xai-key" } }, { dataDir: dir });
    await app.request(
      jsonReq("/api/profile", "PATCH", {
        byokLlmConfigJson: { provider: "grok", model: "grok-3-mini" },
      }),
    );

    expect((await app.request("/api/studio/starters")).status).toBe(200);
    expect((await app.request("/api/studio/starters?category=bad")).status).toBe(400);
    expect(
      (
        await app.request(
          jsonReq("/api/studio/prompts/reading_numbers", "POST", { executeWithByok: true }),
        )
      ).status,
    ).toBe(200);
    expect((await app.request(jsonReq("/api/studio/prompts/unknown", "POST", {}))).status).toBe(
      400,
    );
    expect(
      (
        await app.request(
          jsonReq("/api/studio/bilingual/clean", "POST", { rawText: "rough", useByok: true }),
        )
      ).status,
    ).toBe(200);
  });
});

describe("Intents & cache expiry mode", () => {
  it("covers all intent kinds and expired-only cache purge", async () => {
    const { app } = createTestServer();
    expect(
      (await app.request(jsonReq("/api/xapi/intents", "POST", { kind: "post", text: "Hi" })))
        .status,
    ).toBe(200);
    expect(
      (
        await app.request(
          jsonReq("/api/xapi/intents", "POST", { kind: "reply", inReplyTo: "1", text: "Why?" }),
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await app.request(
          jsonReq("/api/xapi/intents", "POST", {
            kind: "quote",
            quotePostUrl: "https://x.com/a/status/1",
            text: "Agree.",
          }),
        )
      ).status,
    ).toBe(200);
    expect(
      (await app.request(jsonReq("/api/xapi/intents", "POST", { kind: "search", query: "sqlite" })))
        .status,
    ).toBe(200);
    expect(
      (await app.request(jsonReq("/api/xapi/intents", "POST", { kind: "unknown" }))).status,
    ).toBe(400);
    expect((await app.request("/api/xapi/cache?mode=expired", { method: "DELETE" })).status).toBe(
      200,
    );
  });
});

describe("Lab abort, shadowban triggers, and live SSE delivery", () => {
  it("aborts experiments, logs shadowban triggers, and streams live SSE events", async () => {
    const { app, ctx } = createTestServer();
    const expBody = {
      repairRowKey: "likes_no_replies",
      hypothesis: "Add question",
      variableChanged: "ending",
    };
    const expId = await readEntityId(
      await app.request(jsonReq("/api/lab/experiments", "POST", expBody)),
      "experiment",
    );
    expect(
      (await app.request(`/api/lab/experiments/${expId}/abort`, { method: "POST" })).status,
    ).toBe(200);
    expect(
      (await app.request("/api/lab/experiments/missing/abort", { method: "POST" })).status,
    ).toBe(404);
    expect(
      (
        await app.request(
          jsonReq("/api/lab/health", "POST", {
            hasLabelsOrNotices: true,
            nonFollowerImpressionsHealthy: false,
            flaggedTriggers: ["follow_churn"],
          }),
        )
      ).status,
    ).toBe(201);

    const ac = new AbortController();
    const sseRes = await app.request(
      new Request("http://localhost/api/events/stream", { signal: ac.signal }),
    );
    const reader = sseRes.body?.getReader();
    expect(reader).toBeDefined();
    expect(decodeChunk(await reader!.read())).toContain("event: connected");
    ctx.eventBus.publish("xapi.toggle_changed", { xApiEnabled: true });
    expect(decodeChunk(await reader!.read())).toContain("xapi.toggle_changed");
    ac.abort();
    await reader!.cancel();
  });
});
