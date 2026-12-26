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
  const dir = mkdtempSync(join(tmpdir(), "xguru-srv-rpc-"));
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
  return vi.fn<typeof fetch>((input) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url.includes("/users/by/username/")) {
      return Promise.resolve(new Response(JSON.stringify({ data: MOCK_USER }), { status: 200 }));
    }
    if (url.includes("/users/u-1/tweets")) {
      return Promise.resolve(new Response(JSON.stringify({ data: MOCK_TWEETS }), { status: 200 }));
    }
    return Promise.resolve(new Response(JSON.stringify({ data: MOCK_SEARCH }), { status: 200 }));
  });
}

function makePartialPublishFetch() {
  let calls = 0;
  return vi.fn<typeof fetch>(() => {
    calls += 1;
    if (calls === 1) {
      return Promise.resolve(
        new Response(JSON.stringify({ data: { id: "pub-main-7" } }), { status: 201 }),
      );
    }
    return Promise.resolve(new Response("upstream error", { status: 500 }));
  });
}

afterEach(() => {
  while (cleanups.length > 0) {
    cleanups.pop()?.();
  }
});

describe("Typed Hono RPC (hc<AppType>) — X API sync & cache estimate", () => {
  it("exercises typed hc<AppType> X API toggle, estimate, live/cached sync, and cache clear", async () => {
    const { app, dir, dbHandle } = createTestServer(makeMockXFetch());
    saveLocalCredentials(
      { xapi: { bearerToken: "b-tok", oauthAccessToken: "u-tok" } },
      { dataDir: dir },
    );
    const rpcFetch: typeof fetch = (i, init) => Promise.resolve(app.request(i, init));
    const client = hc<AppType>("http://localhost", { fetch: rpcFetch });

    expect((await client.health.$get()).status).toBe(200);
    expect((await client.api.xapi.toggle.$put({ json: { enabled: true } })).status).toBe(200);
    const est = await client.api.xapi.estimate.$post({
      json: { operation: "sync_profile_and_posts", handle: "demo_builder" },
    });
    await expect(est.json()).resolves.toMatchObject({ estimatedCalls: 2, billableCalls: 2 });

    const syncRes = await client.api.xapi.sync.profile.$post({ json: { handle: "demo_builder" } });
    await expect(syncRes.json()).resolves.toMatchObject({ ok: true, mode: "live" });
    expect(dbHandle.repos.operations.listXApiLedger()).toHaveLength(2);

    const cachedEst = await client.api.xapi.estimate.$post({
      json: { operation: "sync_profile_and_posts", handle: "demo_builder" },
    });
    await expect(cachedEst.json()).resolves.toMatchObject({ cacheHits: 2, billableCalls: 0 });
    expect(
      (await client.api.xapi.sync["moving-trains"].$post({ json: { query: "sqlite" } })).status,
    ).toBe(200);
    await expect(
      (await client.api.xapi.cache.$delete({ query: {} })).json(),
    ).resolves.toMatchObject({ mode: "all" });
  });
});

describe("Typed Hono RPC (hc<AppType>) — profile, posts, studio & lab", () => {
  it("sends typed JSON & query payloads across core workspaces", async () => {
    const { app } = createTestServer();
    const rpcFetch: typeof fetch = (i, init) => Promise.resolve(app.request(i, init));
    const client = hc<AppType>("http://localhost", { fetch: rpcFetch });

    expect(
      (await client.api.profile.$patch({ json: { handle: "demo_builder", followerCount: 240 } }))
        .status,
    ).toBe(200);
    const createdPostRes = await client.api.posts.$post({
      json: { body: "Cut query time 60% with SQLite WAL.", numericQaVerified: true },
    });
    expect(createdPostRes.status).toBe(201);
    await expect(createdPostRes.json()).resolves.toMatchObject({
      post: { numericQaVerified: true },
    });
    expect((await client.api.posts.$get({ query: { status: "scratch_24h" } })).status).toBe(200);
    expect(
      (await client.api.studio.lint.$post({ json: { text: "Paid $400 for a desk." } })).status,
    ).toBe(200);
    expect(
      (
        await client.api.lab["stall-diagnosis"].$post({
          json: {
            lockedShape: "list",
            daysSinceStallDetected: 8,
            previousTwoWeekImpressions: 100_000,
            previousTwoWeekFollows: 100,
            currentTwoWeekImpressions: 100_000,
            currentTwoWeekFollows: 40,
            newTopicTests: [],
          },
        })
      ).status,
    ).toBe(200);
  });
});

describe("HITL Publish — Reply #1 partial failure over HTTP", () => {
  it("surfaces Reply #1 HTTP failure explicitly while preserving published main xPostId", async () => {
    const { app, dir } = createTestServer(makePartialPublishFetch());
    saveLocalCredentials(
      { xapi: { bearerToken: "b-tok", oauthAccessToken: "u-tok" } },
      { dataDir: dir },
    );
    await app.request(jsonReq("/api/xapi/toggle", "PUT", { enabled: true }));

    const id = await readEntityId(
      await app.request(
        jsonReq("/api/posts", "POST", {
          body: "Main copy.",
          seededFirstComment: "First comment seed.",
        }),
      ),
      "post",
    );
    const token = await readStringField(
      await app.request(jsonReq(`/api/posts/${id}/gate`, "POST", PASS_GATE)),
      "humanConfirmationToken",
    );
    const res = await app.request(
      jsonReq(`/api/posts/${id}/publish`, "POST", {
        gatePassed: true,
        readAloudConfirmed: true,
        humanConfirmationToken: token,
      }),
    );
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toMatchObject({
      mode: "live",
      xPostId: "pub-main-7",
      replyXPostId: null,
      partialFailure: true,
      post: { xPostId: "pub-main-7", v2BridgeReplyId: null },
      replyError: { mode: "http_error", statusCode: 500, copyReplyText: "First comment seed." },
    });
  });
});
