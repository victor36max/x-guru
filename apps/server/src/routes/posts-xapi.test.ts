import { openDatabase } from "@x-guru/core/db";
import { saveLocalCredentials } from "@x-guru/core/xapi";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createServerRuntime } from "../app.js";
import { jsonReq, readEntityId, readStringField } from "./test-utils.js";

const cleanups: (() => void)[] = [];
const PASS_GATE = {
  strangerLegible: true,
  stopForLineOne: true,
  clearSendability: true,
  onlyIKnowDetail: true,
  stayAndAnswerTwoHours: true,
  readAloudConfirmed: true,
};
const MOCK_USER = {
  id: "u-1",
  username: "demo_builder",
  name: "Alex Demo",
  description: "Builder",
  public_metrics: { followers_count: 240, following_count: 180, tweet_count: 42 },
};
const MOCK_TWEETS = [
  {
    id: "tw-1",
    text: "10 SQLite WAL lessons.",
    created_at: "2026-12-26T11:30:00.000Z",
    public_metrics: { impression_count: 420, like_count: 15 },
  },
];
const MOCK_SEARCH = [
  {
    id: "sr-1",
    text: "You forgot WAL!",
    created_at: "2026-12-26T11:40:00.000Z",
    public_metrics: { impression_count: 3000, like_count: 30 },
  },
];

function createTestServer(fetchFn?: typeof fetch) {
  const dir = mkdtempSync(join(tmpdir(), "xguru-srv-xapi-"));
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

function makeMockXFetch() {
  let seq = 900;
  return vi.fn<typeof fetch>((input) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url.includes("/users/by/username/")) {
      return Promise.resolve(new Response(JSON.stringify({ data: MOCK_USER }), { status: 200 }));
    }
    if (url.includes("/users/u-1/tweets")) {
      return Promise.resolve(new Response(JSON.stringify({ data: MOCK_TWEETS }), { status: 200 }));
    }
    if (url.includes("/tweets/search/recent")) {
      return Promise.resolve(new Response(JSON.stringify({ data: MOCK_SEARCH }), { status: 200 }));
    }
    seq += 1;
    return Promise.resolve(
      new Response(JSON.stringify({ data: { id: `pub-${String(seq)}` } }), { status: 201 }),
    );
  });
}

afterEach(() => {
  while (cleanups.length > 0) {
    cleanups.pop()?.();
  }
});

describe("X API default ON (missing credentials) & explicit OFF mode — zero outbound requests", () => {
  it("reports x_api_credentials_missing when ON without creds and returns offline fallbacks when OFF", async () => {
    const fetchSpy = vi.fn<typeof fetch>(() => {
      throw new Error("No outbound requests allowed without credentials or when OFF");
    });
    const { app } = createTestServer(fetchSpy);
    await expect((await app.request("/api/xapi/status")).json()).resolves.toMatchObject({
      xApiEnabled: true,
      xApiConfigured: false,
      hasSyncedProfile: false,
      stageTier: "stage_0_foundation",
    });
    await expect(
      (
        await app.request(jsonReq("/api/xapi/sync/profile", "POST", { handle: "demo_builder" }))
      ).json(),
    ).resolves.toMatchObject({
      ok: false,
      mode: "missing_credentials",
      reason: "x_api_credentials_missing",
    });

    await app.request(jsonReq("/api/xapi/toggle", "PUT", { enabled: false }));
    await expect((await app.request("/api/xapi/status")).json()).resolves.toMatchObject({
      xApiEnabled: false,
    });
    await expect(
      (
        await app.request(jsonReq("/api/xapi/sync/profile", "POST", { handle: "demo_builder" }))
      ).json(),
    ).resolves.toMatchObject({ ok: false, mode: "offline" });
    await expect(
      (
        await app.request(jsonReq("/api/xapi/sync/moving-trains", "POST", { query: "sqlite" }))
      ).json(),
    ).resolves.toMatchObject({ ok: false, mode: "offline" });
    await expect(
      (
        await app.request(jsonReq("/api/xapi/sync/replies", "POST", { conversationId: "123" }))
      ).json(),
    ).resolves.toMatchObject({ ok: false, mode: "offline" });
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe("X API offline CSV, Archive, and intents", () => {
  it("imports CSV and Archive offline and builds x.com/intent URLs", async () => {
    const { app } = createTestServer();
    const csv = "Post id,Date,Post text,Impressions\n99,2026-12-25T10:00:00Z,Hello 123,500";
    const arch =
      '[{"tweet":{"id_str":"100","full_text":"Second $50","created_at":"2026-12-25T11:00:00Z"}}]';
    await expect(
      (await app.request(jsonReq("/api/xapi/import/csv", "POST", { csvText: csv }))).json(),
    ).resolves.toMatchObject({ importedCount: 1 });
    await expect(
      (await app.request(jsonReq("/api/xapi/import/archive", "POST", { rawText: arch }))).json(),
    ).resolves.toMatchObject({ importedCount: 1 });
    await expect(
      (
        await app.request(
          jsonReq("/api/xapi/intents", "POST", { kind: "follow", handle: "@demo_builder" }),
        )
      ).json(),
    ).resolves.toStrictEqual({ url: "https://x.com/intent/follow?screen_name=demo_builder" });
  });
});

describe("Strict HITL Publish Gate — rejection & batchNumber validation", () => {
  it("rejects invalid batchNumber, ungated queue/publish, and forged confirmation tokens", async () => {
    const { app } = createTestServer();
    expect((await app.request("/api/posts?batchNumber=abc")).status).toBe(400);
    expect((await app.request("/api/posts?batchNumber=0")).status).toBe(400);

    const id = await readEntityId(
      await app.request(
        jsonReq("/api/posts", "POST", {
          body: "SQLite. https://example.com/wal",
          autoSplitLinks: true,
        }),
      ),
      "post",
    );
    const sched = { scheduledFor: "2026-12-26T15:00:00.000Z" };
    expect((await app.request(jsonReq(`/api/posts/${id}/queue`, "POST", sched))).status).toBe(400);
    expect(
      (await app.request(jsonReq(`/api/posts/${id}/publish`, "POST", { gate_passed: false })))
        .status,
    ).toBe(403);
    const token = await readStringField(
      await app.request(jsonReq(`/api/posts/${id}/gate`, "POST", PASS_GATE)),
      "humanConfirmationToken",
    );
    expect(token).toMatch(/^hitl_/u);
    expect(
      (
        await app.request(
          jsonReq(`/api/posts/${id}/publish`, "POST", {
            gate_passed: true,
            read_aloud_confirmed: true,
            human_confirmation_token: "forged",
          }),
        )
      ).status,
    ).toBe(403);
  });
});

describe("Strict HITL Publish Gate — copy-edit invalidation", () => {
  it("clears gatePassed on PATCH copy edit and blocks spaced_queue until re-gated", async () => {
    const { app } = createTestServer();
    const id = await readEntityId(
      await app.request(jsonReq("/api/posts", "POST", { body: "Initial post." })),
      "post",
    );
    await app.request(jsonReq(`/api/posts/${id}/gate`, "POST", PASS_GATE));
    const edited = await app.request(
      jsonReq(`/api/posts/${id}`, "PATCH", { body: "Edited unreviewed copy." }),
    );
    await expect(edited.json()).resolves.toMatchObject({
      post: { gatePassed: false, readAloudConfirmed: false },
    });
    const sched = { scheduledFor: "2026-12-26T15:00:00.000Z" };
    expect((await app.request(jsonReq(`/api/posts/${id}/queue`, "POST", sched))).status).toBe(400);
    await app.request(jsonReq(`/api/posts/${id}/gate`, "POST", PASS_GATE));
    expect((await app.request(jsonReq(`/api/posts/${id}/queue`, "POST", sched))).status).toBe(200);
  });
});

describe("Strict HITL Publish Gate — offline & live pair", () => {
  it("serves offline pack when OFF and posts live pair without overloading v2BridgeReplyId", async () => {
    const fetchSpy = makeMockXFetch();
    const { app, dir, dbHandle } = createTestServer(fetchSpy);
    saveLocalCredentials(
      { xapi: { bearerToken: "b-tok", oauthAccessToken: "u-tok" } },
      { dataDir: dir },
    );
    const id = await readEntityId(
      await app.request(
        jsonReq("/api/posts", "POST", {
          body: "SQLite. https://example.com/wal",
          autoSplitLinks: true,
        }),
      ),
      "post",
    );
    const token = await readStringField(
      await app.request(jsonReq(`/api/posts/${id}/gate`, "POST", PASS_GATE)),
      "humanConfirmationToken",
    );
    const basePub = {
      gate_passed: true,
      read_aloud_confirmed: true,
      human_confirmation_token: token,
    };
    await app.request(jsonReq("/api/xapi/toggle", "PUT", { enabled: false }));
    const offRes = await app.request(
      jsonReq(`/api/posts/${id}/publish`, "POST", {
        ...basePub,
        confirmLocalPublishWhenOffline: false,
      }),
    );
    await expect(offRes.json()).resolves.toMatchObject({ mode: "offline" });
    expect(fetchSpy).not.toHaveBeenCalled();

    await app.request(jsonReq("/api/xapi/toggle", "PUT", { enabled: true }));
    const liveRes = await app.request(jsonReq(`/api/posts/${id}/publish`, "POST", basePub));
    await expect(liveRes.json()).resolves.toMatchObject({
      mode: "live",
      xPostId: "pub-901",
      replyXPostId: "pub-902",
      partialFailure: false,
      replyError: null,
      post: { v2BridgeReplyId: null },
    });
    expect(dbHandle.repos.operations.listXApiLedger()).toHaveLength(2);
  });
});
