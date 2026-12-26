import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createTestDbHarness } from "../db/test-harness.js";
import {
  type PublishGatedPostData,
  type XApiResult,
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

function makePartialFailFetch() {
  let calls = 0;
  return vi.fn<typeof fetch>(() => {
    calls += 1;
    if (calls === 1) {
      return Promise.resolve(
        new Response(JSON.stringify({ data: { id: "x-main-1" } }), { status: 201 }),
      );
    }
    return Promise.resolve(new Response("rate limited", { status: 429 }));
  });
}

function extractFallbackIntentUrl(res: XApiResult<PublishGatedPostData>): string | null {
  return res.ok ? (res.data.replyError?.fallbackReplyIntentUrl ?? null) : null;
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

function createLivePublishClient(fetchFn: typeof fetch) {
  const handle = dbHarness.createTestDb();
  const dir = makeTempDir();
  saveLocalCredentials({ xapi: { bearerToken: "b-1", oauthAccessToken: "u-1" } }, { dataDir: dir });
  const client = createXApiClient({ handle, dataDir: dir, env: {}, fetchFn });
  client.setMasterToggle(true);
  return { handle, client };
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
    const { handle, client } = createLivePublishClient(makeMockPublishFetch([]));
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
  it("publishes main post + Reply #1 without overloading v2BridgeReplyId", async () => {
    const postedBodies: unknown[] = [];
    const { handle, client } = createLivePublishClient(makeMockPublishFetch(postedBodies));
    const { post, token } = createGatedPost(handle);

    const publishedRes = await client.publishGatedPost({
      postId: post.id,
      gatePassed: true,
      readAloudConfirmed: true,
      humanConfirmationToken: token,
    });
    expect(publishedRes).toMatchObject({
      ok: true,
      mode: "live",
      data: {
        xPostId: "x-501",
        replyXPostId: "x-502",
        partialFailure: false,
        replyError: null,
        post: { v2BridgeReplyId: null },
      },
    });
    expect(postedBodies).toStrictEqual([
      { text: "Main body." },
      { text: "https://example.com", reply: { in_reply_to_tweet_id: "x-501" } },
    ]);
  });
});

describe("X API client HITL publish — partial failure & edit reset", () => {
  it("surfaces Reply #1 failure explicitly while preserving published main tweet ID", async () => {
    const { handle, client } = createLivePublishClient(makePartialFailFetch());
    const { post, token } = createGatedPost(handle);

    const res = await client.publishGatedPost({
      postId: post.id,
      gatePassed: true,
      readAloudConfirmed: true,
      humanConfirmationToken: token,
    });
    expect(res).toMatchObject({
      ok: true,
      mode: "live",
      data: {
        xPostId: "x-main-1",
        replyXPostId: null,
        partialFailure: true,
        post: { xPostId: "x-main-1", v2BridgeReplyId: null },
        replyError: { mode: "http_error", statusCode: 429, copyReplyText: "https://example.com" },
      },
    });
    expect(extractFallbackIntentUrl(res)).toContain("in_reply_to=x-main-1");
  });

  it("invalidates gatePassed & readAloudConfirmed when post or reply copy is edited", () => {
    const handle = dbHarness.createTestDb();
    const { post } = createGatedPost(handle);
    expect(post.gatePassed).toBe(true);
    expect(handle.repos.posts.queuePostForSpacing(post.id, "2026-12-27T10:00:00.000Z").status).toBe(
      "spaced_queue",
    );

    const edited = handle.repos.posts.updatePost(post.id, { body: "Unreviewed edited copy" });
    expect(edited).toMatchObject({
      gatePassed: false,
      readAloudConfirmed: false,
      fiveChecksJson: null,
      status: "scratch_24h",
    });
    expect(() =>
      handle.repos.posts.queuePostForSpacing(post.id, "2026-12-27T11:00:00.000Z"),
    ).toThrow(/5-Check Publish Gate/u);
  });
});
