import { openDatabase } from "@x-guru/core/db";
import { saveLocalCredentials } from "@x-guru/core/xapi";
import { hc } from "hono/client";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type AppType, createServerRuntime } from "../app.js";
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
  username: "victor36max_",
  name: "Victor",
  description: "Builder",
  public_metrics: { followers_count: 67, following_count: 137, tweet_count: 12 },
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

describe("X API OFF mode — zero outbound requests", () => {
  it("returns valid offline fallbacks for all sync routes when OFF", async () => {
    const fetchSpy = vi.fn<typeof fetch>(() => {
      throw new Error("No outbound requests allowed when OFF");
    });
    const { app } = createTestServer(fetchSpy);
    await expect((await app.request("/api/xapi/status")).json()).resolves.toMatchObject({
      xApiEnabled: false,
    });
    await expect(
      (
        await app.request(jsonReq("/api/xapi/sync/profile", "POST", { handle: "victor36max_" }))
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
          jsonReq("/api/xapi/intents", "POST", { kind: "follow", handle: "@victor36max_" }),
        )
      ).json(),
    ).resolves.toStrictEqual({ url: "https://x.com/intent/follow?screen_name=victor36max_" });
  });
});

describe("X API ON mode: estimate, ledger, cache, and hc<AppType>", () => {
  it("estimates calls, writes x_api_ledger, clears cache, and works with hc<AppType>", async () => {
    const { app, dir, dbHandle } = createTestServer(makeMockXFetch());
    saveLocalCredentials(
      { xapi: { bearerToken: "b-tok", oauthAccessToken: "u-tok" } },
      { dataDir: dir },
    );

    await app.request(jsonReq("/api/xapi/toggle", "PUT", { enabled: true }));
    const est = await app.request(
      jsonReq("/api/xapi/estimate", "POST", {
        operation: "sync_profile_and_posts",
        handle: "victor36max_",
      }),
    );
    await expect(est.json()).resolves.toMatchObject({ estimatedCalls: 2, billableCalls: 2 });
    await expect(
      (
        await app.request(jsonReq("/api/xapi/sync/profile", "POST", { handle: "victor36max_" }))
      ).json(),
    ).resolves.toMatchObject({ ok: true, mode: "live" });
    expect(dbHandle.repos.operations.listXApiLedger()).toHaveLength(2);
    await expect(
      (
        await app.request(jsonReq("/api/xapi/sync/moving-trains", "POST", { query: "sqlite" }))
      ).json(),
    ).resolves.toMatchObject({ ok: true });
    await expect(
      (await app.request("/api/xapi/cache", { method: "DELETE" })).json(),
    ).resolves.toMatchObject({ mode: "all" });
    const rpcFetch: typeof fetch = (i, init) => Promise.resolve(app.request(i, init));
    expect((await hc<AppType>("http://localhost", { fetch: rpcFetch }).health.$get()).status).toBe(
      200,
    );
  });
});

describe("Strict HITL Publish Gate — rejection", () => {
  it("rejects ungated or forged-token publish and blocks ungated queue", async () => {
    const { app } = createTestServer();
    const id = await readEntityId(
      await app.request(
        jsonReq("/api/posts", "POST", {
          body: "SQLite. https://example.com/wal",
          autoSplitLinks: true,
        }),
      ),
      "post",
    );
    expect(
      (
        await app.request(
          jsonReq(`/api/posts/${id}/queue`, "POST", { scheduledFor: "2026-12-26T15:00:00.000Z" }),
        )
      ).status,
    ).toBe(400);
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
    expect(
      (
        await app.request(
          jsonReq(`/api/posts/${id}/queue`, "POST", { scheduledFor: "2026-12-26T15:00:00.000Z" }),
        )
      ).status,
    ).toBe(200);
  });
});

describe("Strict HITL Publish Gate — offline & live", () => {
  it("serves offline pack when OFF and posts main + Reply #1 when ON", async () => {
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
    const offBody = {
      gate_passed: true,
      read_aloud_confirmed: true,
      human_confirmation_token: token,
      confirmLocalPublishWhenOffline: false,
    };
    await expect(
      (await app.request(jsonReq(`/api/posts/${id}/publish`, "POST", offBody))).json(),
    ).resolves.toMatchObject({ mode: "offline" });
    expect(fetchSpy).not.toHaveBeenCalled();

    await app.request(jsonReq("/api/xapi/toggle", "PUT", { enabled: true }));
    const liveBody = {
      gate_passed: true,
      read_aloud_confirmed: true,
      human_confirmation_token: token,
    };
    await expect(
      (await app.request(jsonReq(`/api/posts/${id}/publish`, "POST", liveBody))).json(),
    ).resolves.toMatchObject({ mode: "live", xPostId: "pub-901", replyXPostId: "pub-902" });
    expect(dbHandle.repos.operations.listXApiLedger()).toHaveLength(2);
  });
});
