import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createTestDbHarness } from "../db/test-harness.js";
import { createXApiClient, saveLocalCredentials } from "./index.js";

const dbHarness = createTestDbHarness("xguru-xapi-sync-status-");
const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "xguru-xapi-sync-creds-"));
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

const PROFILE_PAYLOAD = {
  id: "u-77",
  username: "demo_builder",
  name: "Alex Demo",
  description: "Building local-first tools.",
  pinned_tweet_id: "t-1",
  verified: true,
  verified_type: "blue",
  public_metrics: { followers_count: 240, following_count: 180, tweet_count: 42 },
};

const POSTS_PAYLOAD = [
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

function createPartialFailureFetch(shouldFailPosts: () => boolean) {
  return vi.fn<typeof fetch>((input) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url.includes("/users/by/username/missing_user")) {
      return jsonResp({ data: null, errors: [{ detail: "User not found" }] }, 200);
    }
    if (url.includes("/users/by/username/")) {
      return jsonResp({ data: PROFILE_PAYLOAD }, 200);
    }
    if (url.includes("/users/u-77/tweets")) {
      return shouldFailPosts()
        ? jsonResp({ title: "Internal Error" }, 500)
        : jsonResp({ data: POSTS_PAYLOAD }, 200);
    }
    return Promise.resolve(new Response("Not found", { status: 404 }));
  });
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

describe("hasSyncedProfile false-positive protection", () => {
  it("stays false after non-owner lookups, HTTP 200 data:null payloads, and partial sync failures", async () => {
    const handle = dbHarness.createTestDb();
    const dir = makeTempDir();
    saveLocalCredentials({ xapi: { bearerToken: "b-9999" } }, { dataDir: dir });

    let failPostsFetch = true;
    const client = createXApiClient({
      handle,
      dataDir: dir,
      env: {},
      fetchFn: createPartialFailureFetch(() => failPostsFetch),
      now: () => new Date("2026-12-26T12:00:00.000Z"),
    });

    expect(await client.getProfileByHandle("@other_creator")).toMatchObject({ ok: true });
    expect(client.getStatus()).toMatchObject({ hasSyncedProfile: false, lastXSyncAt: null });

    expect(await client.getProfileByHandle("@missing_user")).toMatchObject({ ok: false });
    expect(client.getStatus()).toMatchObject({ hasSyncedProfile: false, lastXSyncAt: null });

    expect(await client.syncProfileAndPosts("@demo_builder")).toMatchObject({ ok: false });
    expect(client.getStatus()).toMatchObject({ hasSyncedProfile: false, lastXSyncAt: null });

    failPostsFetch = false;
    expect(await client.syncProfileAndPosts("@demo_builder", { forceRefresh: true })).toMatchObject(
      { ok: true },
    );
    expect(client.getStatus()).toMatchObject({
      hasSyncedProfile: true,
      lastXSyncAt: "2026-12-26T12:00:00.000Z",
    });
  });
});
