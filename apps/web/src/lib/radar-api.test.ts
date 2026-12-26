import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { jsonResponse } from "../test/test-helpers";
import {
  buildClientFollowIntentUrl,
  buildClientPostIntentUrl,
  buildClientReplyIntentUrl,
  buildClientSearchIntentUrl,
  classifyCriticComment,
  copyTextToClipboard,
  copyWithCallback,
  createRadarPost,
  estimateMovingTrainsSync,
  estimateRepliesSync,
  extractXPostIdFromUrl,
  fetchCriticTriage,
  fetchPublishedPosts,
  fetchRadarCrm,
  fetchRadarReplies,
  lintHumanReply,
  logHumanReply,
  recordZeroPitchDm,
  runQuoteCoach,
  sendPreciseCriticToV2Mine,
  syncMovingTrains,
  syncPostReplies,
  upsertRadarCrm,
} from "./radar-api";

describe("radar-api URL and clipboard helpers", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("extracts X post IDs and builds intent URLs", () => {
    expect(extractXPostIdFromUrl("2134111191274328459")).toBe("2134111191274328459");
    expect(extractXPostIdFromUrl("https://x.com/alice/status/2134111191274328459?s=20")).toBe(
      "2134111191274328459",
    );
    expect(extractXPostIdFromUrl("not-a-post-url")).toBeNull();
    expect(buildClientPostIntentUrl("Hello world", "https://x.com/a/status/123456")).toContain(
      "url=https%3A%2F%2Fx.com%2Fa%2Fstatus%2F123456",
    );
    expect(buildClientPostIntentUrl("   ")).toBe("https://x.com/intent/tweet");
    expect(buildClientReplyIntentUrl("Why?", "123456")).toContain("in_reply_to=123456");
    expect(buildClientReplyIntentUrl("   ", null)).toBe("https://x.com/intent/tweet");
    expect(buildClientFollowIntentUrl("@alice")).toBe(
      "https://x.com/intent/follow?screen_name=alice",
    );
    expect(buildClientSearchIntentUrl("startups")).toContain("q=startups&f=live");
  });

  it("handles clipboard copy success, rejection, and unavailable API", async () => {
    const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue();
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    await expect(copyTextToClipboard("hello")).resolves.toBe(true);

    const callbackDone = new Promise<boolean>((resolve) => {
      copyWithCallback("via callback", resolve);
    });
    await expect(callbackDone).resolves.toBe(true);

    writeText.mockRejectedValueOnce(new Error("denied"));
    await expect(copyTextToClipboard("fail")).resolves.toBe(false);

    Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
    await expect(copyTextToClipboard("missing")).resolves.toBe(false);
  });
});

describe("radar-api GET queries", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("fetches replies, CRM, triage, and published posts", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        jsonResponse({
          replyDate: "2026-12-26",
          count: 1,
          capStatus: "ok",
          evaluation: {
            count: 1,
            remaining: 79,
            status: "ok",
            frictionRequired: false,
            message: "",
          },
          pace: { status: "ok", repliesInWindow: 1, cooldownMs: 0, message: "" },
          replies: [],
        }),
      )
      .mockResolvedValueOnce(jsonResponse({ regulars: [], dailyTargets: [], allContacts: [] }))
      .mockResolvedValueOnce(jsonResponse({ items: [] }))
      .mockResolvedValueOnce(jsonResponse({ posts: [] }));

    await expect(fetchRadarReplies()).resolves.toMatchObject({ count: 1 });
    await expect(fetchRadarCrm()).resolves.toMatchObject({ regulars: [] });
    await expect(fetchCriticTriage()).resolves.toMatchObject({ items: [] });
    await expect(fetchPublishedPosts()).resolves.toMatchObject({ posts: [] });
  });
});

async function runCoreRadarMutations() {
  await expect(upsertRadarCrm({ handle: "alice", isMutual: true })).resolves.toMatchObject({
    contact: { handle: "alice" },
  });
  await expect(recordZeroPitchDm("@alice")).resolves.toMatchObject({
    contact: { handle: "alice" },
  });
  await expect(classifyCriticComment("Missing Germany")).resolves.toMatchObject({
    bucket: "precise",
  });
  await expect(lintHumanReply("Why?")).resolves.toMatchObject({ lint: { passed: true } });
  await expect(logHumanReply({ targetHandle: "alice", replyBody: "Why?" })).resolves.toMatchObject({
    dailyCount: 2,
  });
  await expect(
    runQuoteCoach({
      quoteText: "We cut p99 latency 40%.",
      sourceAgeMinutes: 25,
      sourceIsClimbing: true,
      topic: "startups",
      canStayForFirst20Replies: true,
    }),
  ).resolves.toMatchObject({ validation: { passed: true } });
}

describe("radar-api POST/PUT mutations", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("posts mutations for CRM, triage, replies, quote coach, V2 mine, and X API sync", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(jsonResponse({ contact: { id: "c1", handle: "alice" } }))
      .mockResolvedValueOnce(jsonResponse({ contact: { id: "c1", handle: "alice" } }))
      .mockResolvedValueOnce(
        jsonResponse({
          bucket: "precise",
          action: "v2",
          v2Candidate: true,
          reasons: [],
          guidance: "",
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({ lint: { passed: true }, aiSlop: { isSlop: false }, intentUrl: "" }),
      )
      .mockResolvedValueOnce(jsonResponse({ reply: { id: "r1" }, dailyCount: 2, capStatus: "ok" }))
      .mockResolvedValueOnce(jsonResponse({ validation: { passed: true }, intentUrl: "" }))
      .mockResolvedValueOnce(jsonResponse({ estimatedCalls: 1, billableUnits: 1, endpoints: [] }))
      .mockResolvedValueOnce(jsonResponse({ ok: true, mode: "live", data: [] }))
      .mockResolvedValueOnce(jsonResponse({ estimatedCalls: 1, billableUnits: 1, endpoints: [] }))
      .mockResolvedValueOnce(jsonResponse({ ok: true, mode: "live", data: [] }))
      .mockResolvedValueOnce(jsonResponse({ post: { id: "p1" } }))
      .mockResolvedValueOnce(jsonResponse({ clusters: [] }));

    await runCoreRadarMutations();
    await expect(estimateMovingTrainsSync("startups")).resolves.toMatchObject({
      estimatedCalls: 1,
    });
    await expect(syncMovingTrains("startups")).resolves.toMatchObject({ ok: true });
    await expect(estimateRepliesSync("123456")).resolves.toMatchObject({ estimatedCalls: 1 });
    await expect(syncPostReplies("123456")).resolves.toMatchObject({ ok: true });
    await expect(createRadarPost({ kind: "quote", body: "Quote text" })).resolves.toMatchObject({
      post: { id: "p1" },
    });
    await expect(sendPreciseCriticToV2Mine("p1", "Missing Germany")).resolves.toMatchObject({
      clusters: [],
    });
  });
});
