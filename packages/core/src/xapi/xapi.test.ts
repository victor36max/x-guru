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
  username: "victor36max_",
  name: "Victor",
  description: "Building local-first tools.",
  pinned_tweet_id: "t-1",
  verified: true,
  verified_type: "blue",
  public_metrics: { followers_count: 67, following_count: 137, tweet_count: 12 },
};

const MOCK_POST_DATA = [
  {
    id: "t-1",
    text: "First real post with 67 followers.",
    created_at: "2026-12-26T11:30:00.000Z",
    public_metrics: {
      impression_count: 268,
      like_count: 12,
      reply_count: 4,
      retweet_count: 1,
      quote_count: 0,
      bookmark_count: 3,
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

function makeMockXApiFetch() {
  return vi.fn<typeof fetch>((input) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    return resolveMockXApiResponse(url);
  });
}

function createGatedPost(handle: ReturnType<typeof dbHarness.createTestDb>) {
  const post = handle.repos.posts.createScratchPost({
    body: "Main body.",
    splitLinkReply: "https://example.com",
  });
  handle.repos.posts.recordFiveChecksGate(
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
    post,
    token: createHumanPublishConfirmationToken(post.id, post.body, post.splitLinkReply),
  };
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

describe("X API client offline mode (Master Toggle OFF)", () => {
  it("makes ZERO outbound requests when toggle is OFF and returns offline fallbacks", async () => {
    const handle = dbHarness.createTestDb();
    const fetchSpy = vi.fn<typeof fetch>(() => {
      throw new Error("Outbound fetch MUST NOT be called when OFF");
    });
    const client = createXApiClient({ handle, dataDir: makeTempDir(), env: {}, fetchFn: fetchSpy });

    expect(client.getStatus().xApiEnabled).toBe(false);
    expect(await client.getProfileByHandle("@victor36max_")).toMatchObject({
      ok: false,
      mode: "offline",
    });
    expect(await client.syncProfileAndPosts("@victor36max_")).toMatchObject({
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
  it("estimates calls before fetching, caches in SQLite, and writes x_api_ledger", async () => {
    const handle = dbHarness.createTestDb();
    const dir = makeTempDir();
    saveLocalCredentials(
      { xapi: { bearerToken: "b-9999", oauthAccessToken: "u-8888" } },
      { dataDir: dir },
    );
    const fetchSpy = makeMockXApiFetch();
    const client = createXApiClient({
      handle,
      dataDir: dir,
      env: {},
      fetchFn: fetchSpy,
      now: () => new Date("2026-12-26T12:00:00.000Z"),
    });
    client.setMasterToggle(true);

    expect(
      client.estimateOperation({ operation: "sync_profile_and_posts", handle: "victor36max_" }),
    ).toMatchObject({ estimatedCalls: 2, withinBudget: true });
    expect(await client.syncProfileAndPosts("victor36max_", { dryRun: true })).toMatchObject({
      ok: false,
      mode: "dry_run",
    });
    expect(fetchSpy).not.toHaveBeenCalled();

    expect(await client.syncProfileAndPosts("victor36max_", { triggeredBy: "cli" })).toMatchObject({
      ok: true,
      mode: "live",
    });
    expect(await client.syncProfileAndPosts("victor36max_", { triggeredBy: "mcp" })).toMatchObject({
      ok: true,
      mode: "cache",
    });
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(handle.repos.operations.listXApiLedger()).toHaveLength(4);
  });
});

describe("X API moving trains, replies, and budget", () => {
  it("filters >2h stations, fetches replies, and blocks once daily credit budget is reached", async () => {
    const handle = dbHarness.createTestDb();
    const dir = makeTempDir();
    saveLocalCredentials({ xapi: { bearerToken: "b-9999" } }, { dataDir: dir });
    const client = createXApiClient({
      handle,
      dataDir: dir,
      env: {},
      fetchFn: makeMockXApiFetch(),
      now: () => new Date("2026-12-26T12:00:00.000Z"),
    });
    client.setMasterToggle(true);

    expect(await client.searchMovingTrains("sqlite")).toMatchObject({
      ok: true,
      data: [{ id: "mt-fresh", ageMinutes: 30 }],
    });
    expect(await client.getPostReplies("t-1")).toMatchObject({ ok: true, data: [{ id: "r-1" }] });
    handle.repos.profile.updateProfile({ dailyCreditBudget: 2 });
    expect(await client.searchMovingTrains("over-budget")).toMatchObject({
      ok: false,
      mode: "budget_exceeded",
    });
  });
});
