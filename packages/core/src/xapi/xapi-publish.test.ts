import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createTestDbHarness } from "../db/test-harness.js";
import {
  createHumanPublishConfirmationToken,
  createXApiClient,
  saveLocalCredentials,
  verifyHumanPublishConfirmationToken,
} from "./index.js";

const dbHarness = createTestDbHarness("xguru-xapi-pub-");
const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "xguru-xapi-pub-creds-"));
  tempDirs.push(dir);
  return dir;
}

function makeMockPublishFetch(postedBodies: unknown[]) {
  let nextId = 500;
  return vi.fn<typeof fetch>((_input, init) => {
    if (typeof init?.body === "string") {
      postedBodies.push(JSON.parse(init.body));
    }
    nextId += 1;
    return Promise.resolve(
      new Response(JSON.stringify({ data: { id: `x-${String(nextId)}` } }), { status: 201 }),
    );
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

describe("X API client HITL publish — rejection", () => {
  it("rejects missing gate or forged confirmation token", async () => {
    const handle = dbHarness.createTestDb();
    const dir = makeTempDir();
    saveLocalCredentials(
      { xapi: { bearerToken: "b-1", oauthAccessToken: "u-1" } },
      { dataDir: dir },
    );
    const client = createXApiClient({
      handle,
      dataDir: dir,
      env: {},
      fetchFn: makeMockPublishFetch([]),
    });
    client.setMasterToggle(true);

    const ungated = handle.repos.posts.createScratchPost({ body: "Ungated" });
    expect(
      await client.publishGatedPost({
        postId: ungated.id,
        gatePassed: false,
        readAloudConfirmed: true,
        humanConfirmationToken: "x",
      }),
    ).toMatchObject({ ok: false, mode: "gate_rejected" });
    const { post } = createGatedPost(handle);
    expect(
      verifyHumanPublishConfirmationToken("wrong", post.id, post.body, post.splitLinkReply),
    ).toBe(false);
    expect(
      await client.publishGatedPost({
        postId: post.id,
        gatePassed: true,
        readAloudConfirmed: true,
        humanConfirmationToken: "forged",
      }),
    ).toMatchObject({ ok: false, mode: "gate_rejected" });
  });
});

describe("X API client HITL publish — confirmed live pair", () => {
  it("publishes main post + Reply #1 when gated and confirmed", async () => {
    const handle = dbHarness.createTestDb();
    const dir = makeTempDir();
    saveLocalCredentials(
      { xapi: { bearerToken: "b-1", oauthAccessToken: "u-1" } },
      { dataDir: dir },
    );
    const postedBodies: unknown[] = [];
    const client = createXApiClient({
      handle,
      dataDir: dir,
      env: {},
      fetchFn: makeMockPublishFetch(postedBodies),
    });
    client.setMasterToggle(true);

    const { post, token } = createGatedPost(handle);
    expect(
      await client.publishGatedPost({
        postId: post.id,
        gatePassed: true,
        readAloudConfirmed: true,
        humanConfirmationToken: token,
      }),
    ).toMatchObject({ ok: true, mode: "live", data: { xPostId: "x-501", replyXPostId: "x-502" } });
    expect(postedBodies).toStrictEqual([
      { text: "Main body." },
      { text: "https://example.com", reply: { in_reply_to_tweet_id: "x-501" } },
    ]);
  });
});
