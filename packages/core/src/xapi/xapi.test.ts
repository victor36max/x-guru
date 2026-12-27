import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createTestDbHarness } from "../db/test-harness.js";
import {
  createHumanPublishConfirmationToken,
  createXApiClient,
  saveLocalCredentials,
} from "./index.js";

const dbHarness = createTestDbHarness("xguru-xapi-client-");
const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "xguru-xapi-creds-"));
  tempDirs.push(dir);
  return dir;
}

function jsonResp(payload: unknown, status = 200): Promise<Response> {
  return Promise.resolve(
    new Response(JSON.stringify(payload), {
      status,
      headers: { "Content-Type": "application/json" },
    }),
  );
}

const MOCK_PROFILE_DATA = {
  id: "u-77",
  username: "demo_builder",
  name: "Alex Demo",
  description: "Building local-first tools.",
  pinned_tweet_id: "t-1",
  verified: true,
  verified_type: "blue",
  public_metrics: { followers_count: 240, following_count: 180, tweet_count: 42 },
};

const MOCK_POST_DATA = [
  {
    id: "t-1",
    text: "First real post from a synthetic creator fixture.",
    created_at: "2026-12-26T11:30:00.000Z",
    public_metrics: {
      impression_count: 410,
      like_count: 18,
      reply_count: 5,
      retweet_count: 2,
      quote_count: 1,
      bookmark_count: 6,
    },
  },
];

function resolveMockXApiResponse(url: string): Promise<Response> {
  if (url.includes("/users/by/username/")) {
    return jsonResp({ data: MOCK_PROFILE_DATA });
  }
  if (url.includes("/users/u-77/tweets")) {
    return jsonResp({ data: MOCK_POST_DATA });
  }
  if (url.includes("conversation_id%3A")) {
    return jsonResp({
      data: [
        {
          id: "r-1",
          text: "You forgot WAL busy_timeout!",
          created_at: "2026-12-26T11:45:00.000Z",
          public_metrics: { like_count: 5 },
        },
      ],
    });
  }
  if (url.includes("/tweets/search/recent")) {
    return jsonResp({
      data: [
        {
          id: "mt-fresh",
          text: "Climbing 30m old",
          created_at: "2026-12-26T11:30:00.000Z",
          public_metrics: { impression_count: 9000, like_count: 120 },
        },
        {
          id: "mt-old",
          text: "Station 5h old",
          created_at: "2026-12-26T07:00:00.000Z",
          public_metrics: { impression_count: 50_000, like_count: 500 },
        },
      ],
    });
  }
  return Promise.resolve(new Response("Not found", { status: 404 }));
}

function makeMockXApiFetch(seenUrls?: string[]) {
  return vi.fn<typeof fetch>((input) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    seenUrls?.push(url);
    return resolveMockXApiResponse(url);
  });
}

function createGatedPost(handle: ReturnType<typeof dbHarness.createTestDb>) {
  const post = handle.repos.posts.createScratchPost({
    body: "Main body.",
    splitLinkReply: "https://example.com",
  });
  const gated = handle.repos.posts.recordFiveChecksGate(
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
  return {
    post: gated,
    token: createHumanPublishConfirmationToken(gated.id, gated.body, gated.splitLinkReply),
  };
}

function createLiveClient(seenUrls?: string[]) {
  const handle = dbHarness.createTestDb();
  const dir = makeTempDir();
  saveLocalCredentials(
    { xapi: { bearerToken: "b-9999", oauthAccessToken: "u-8888" } },
    { dataDir: dir },
  );
  const fetchSpy = makeMockXApiFetch(seenUrls);
  const client = createXApiClient({
    handle,
    dataDir: dir,
    env: {},
    fetchFn: fetchSpy,
    now: () => new Date("2026-12-26T12:00:00.000Z"),
  });
  client.setMasterToggle(true);
  return { handle, client, fetchSpy };
}

afterEach(() => {
  dbHarness.cleanup();
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir !== undefined) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("X API client default ON & missing credentials", () => {
  it("defaults to xApiEnabled=true and reports x_api_credentials_missing when unconfigured", async () => {
    const handle = dbHarness.createTestDb();
    const fetchSpy = vi.fn<typeof fetch>(() => {
      throw new Error("Outbound fetch MUST NOT be called without credentials");
    });
    const client = createXApiClient({ handle, dataDir: makeTempDir(), env: {}, fetchFn: fetchSpy });

    expect(client.getStatus()).toMatchObject({
      xApiEnabled: true,
      xApiConfigured: false,
      hasSyncedProfile: false,
      lastXSyncAt: null,
      stageTier: "stage_0_foundation",
    });
    expect(await client.getProfileByHandle("@demo_builder")).toMatchObject({
      ok: false,
      mode: "missing_credentials",
      reason: "x_api_credentials_missing",
    });
    expect(
      client.estimateOperation({ operation: "sync_profile_and_posts", handle: "demo_builder" })
        .blockedReason,
    ).toContain("x_api_credentials_missing");
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe("X API client explicit offline mode", () => {
  it("makes zero outbound requests and returns offline fallbacks when explicitly toggled OFF", async () => {
    const handle = dbHarness.createTestDb();
    const fetchSpy = vi.fn<typeof fetch>(() => {
      throw new Error("Outbound fetch MUST NOT be called when OFF");
    });
    const client = createXApiClient({ handle, dataDir: makeTempDir(), env: {}, fetchFn: fetchSpy });
    client.setMasterToggle(false);

    expect(client.getStatus().xApiEnabled).toBe(false);
    expect(await client.getProfileByHandle("@demo_builder")).toMatchObject({
      ok: false,
      mode: "offline",
      reason: "x_api_toggle_off",
    });
    expect(await client.syncProfileAndPosts("@demo_builder")).toMatchObject({
      ok: false,
      mode: "offline",
    });
    expect(await client.searchMovingTrains("sqlite")).toMatchObject({ ok: false, mode: "offline" });
    expect(await client.getPostReplies("987654")).toMatchObject({ ok: false, mode: "offline" });

    const { post, token } = createGatedPost(handle);
    expect(
      await client.publishGatedPost({
        postId: post.id,
        gatePassed: true,
        readAloudConfirmed: true,
        humanConfirmationToken: token,
      }),
    ).toMatchObject({ ok: false, mode: "offline", fallback: { xApiEnabled: false } });
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(handle.repos.operations.listXApiLedger()).toHaveLength(0);
  });
});

describe("X API client live sync, estimate, and cache", () => {
  it("estimates calls, caches in SQLite, and serves cached sync at 0 remaining budget", async () => {
    const { handle, client, fetchSpy } = createLiveClient();

    expect(
      client.estimateOperation({ operation: "sync_profile_and_posts", handle: "demo_builder" }),
    ).toMatchObject({ estimatedCalls: 2, billableCalls: 2, cacheHits: 0, withinBudget: true });
    expect(await client.syncProfileAndPosts("demo_builder", { dryRun: true })).toMatchObject({
      ok: false,
      mode: "dry_run",
    });
    expect(fetchSpy).not.toHaveBeenCalled();

    expect(await client.syncProfileAndPosts("demo_builder", { triggeredBy: "cli" })).toMatchObject({
      ok: true,
      mode: "live",
    });
    expect(client.getStatus()).toMatchObject({
      xApiConfigured: true,
      hasSyncedProfile: true,
      lastXSyncAt: "2026-12-26T12:00:00.000Z",
      stageTier: "stage_1_signal",
    });

    handle.repos.profile.updateProfile({ dailyCreditBudget: 2 });
    expect(
      client.estimateOperation({ operation: "sync_profile_and_posts", handle: "demo_builder" }),
    ).toMatchObject({ cacheHits: 2, billableCalls: 0, remainingBudget: 0, withinBudget: true });
    expect(
      await client.syncProfileAndPosts("demo_builder", { triggeredBy: "agent" }),
    ).toMatchObject({
      ok: true,
      mode: "cache",
    });
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    const ledger = handle.repos.operations.listXApiLedger();
    expect(ledger).toHaveLength(4);
    expect(ledger.filter((entry) => entry.triggeredBy === "agent")).toHaveLength(2);
  });
});

describe("X API moving trains, replies, URL encoding, and budget", () => {
  it("encodes path parameters, filters >2h stations, fetches replies, and enforces daily budget", async () => {
    const seenUrls: string[] = [];
    const { handle, client } = createLiveClient(seenUrls);

    await client.getProfileByHandle("user/with?bad");
    expect(seenUrls[0]).toContain("/users/by/username/user%2Fwith%3Fbad");

    expect(await client.searchMovingTrains("sqlite")).toMatchObject({
      ok: true,
      data: [{ id: "mt-fresh", ageMinutes: 30 }],
    });
    expect(await client.getPostReplies("t-1")).toMatchObject({ ok: true, data: [{ id: "r-1" }] });
    handle.repos.profile.updateProfile({ dailyCreditBudget: 3 });
    expect(await client.searchMovingTrains("over-budget")).toMatchObject({
      ok: false,
      mode: "budget_exceeded",
    });
  });
});
