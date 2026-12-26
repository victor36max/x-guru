import { afterEach, describe, expect, it, vi } from "vitest";
import { makeIntroVersion, makePost, mockClipboard } from "../test/studio-test-helpers";
import { jsonResponse } from "../test/test-helpers";
import {
  buildAvailabilitySlotOptions,
  buildEmptyDraft,
  buildIntentTweetUrl,
  copyTextToClipboard,
  draftFromPost,
  extractFirstTwoLines,
  formatMmSs,
  replaceFirstLine,
} from "../workspaces/studio/studio-state";
import { deletePost } from "./api-client";
import {
  cleanBilingualDraft,
  createIntroVersion,
  createPost,
  fetchIntros,
  fetchPostDetails,
  fetchPosts,
  patchIntroMetrics,
  patchPost,
  pinIntroVersion,
  publishPost,
  queuePostSpacing,
  selectPostHook,
  submitPostGate,
  upsertPostHooks,
} from "./studio-api";

async function exercisePostEndpoints() {
  const fetchMock = vi.spyOn(globalThis, "fetch");
  fetchMock.mockResolvedValueOnce(jsonResponse({ posts: [makePost()] }));
  await expect(fetchPosts("scratch_24h")).resolves.toMatchObject({ posts: [{ id: "post-1" }] });

  fetchMock.mockResolvedValueOnce(jsonResponse({ post: makePost(), hooks: [] }));
  await expect(fetchPostDetails("post-1")).resolves.toMatchObject({ post: { id: "post-1" } });

  fetchMock.mockResolvedValueOnce(jsonResponse({ post: makePost() }, 201));
  await expect(createPost({ body: "Test post" })).resolves.toMatchObject({
    post: { id: "post-1" },
  });

  fetchMock.mockResolvedValueOnce(jsonResponse({ post: makePost({ body: "Edited" }) }));
  await expect(patchPost("post-1", { body: "Edited" })).resolves.toMatchObject({
    post: { body: "Edited" },
  });

  fetchMock.mockResolvedValueOnce(jsonResponse({ deleted: true, id: "post-1" }));
  await expect(deletePost("post-1")).resolves.toMatchObject({ deleted: true });

  fetchMock.mockResolvedValueOnce(jsonResponse({ hooks: [] }));
  await expect(upsertPostHooks("post-1", [{ slot: 1, text: "Hook 1" }])).resolves.toStrictEqual({
    hooks: [],
  });

  fetchMock.mockResolvedValueOnce(
    jsonResponse({
      hook: { id: "h4", postId: "post-1", slot: 4, text: "Hook 4", selected: true },
    }),
  );
  await expect(selectPostHook("post-1", 4)).resolves.toMatchObject({ hook: { slot: 4 } });
}

async function exerciseGateAndQueueEndpoints() {
  const fetchMock = vi.spyOn(globalThis, "fetch");
  fetchMock.mockResolvedValueOnce(
    jsonResponse({
      post: makePost(),
      gateResult: { score: 5, total: 5, decision: "pass", gatePassed: true, message: "OK" },
      humanConfirmationToken: "tok-1",
    }),
  );
  await expect(
    submitPostGate("post-1", {
      strangerLegible: true,
      stopForLineOne: true,
      clearSendability: true,
      onlyIKnowDetail: true,
      stayAndAnswerTwoHours: true,
      readAloudConfirmed: true,
    }),
  ).resolves.toMatchObject({ humanConfirmationToken: "tok-1" });

  fetchMock.mockResolvedValueOnce(
    jsonResponse({
      post: makePost({ status: "spaced_queue" }),
      spacing: { effectiveScorePercent: 100, warning: null, slots: [] },
      xApiEnabled: false,
      offlinePack: { copyText: "x", xIntentUrl: "https://x.com/intent/tweet" },
    }),
  );
  await expect(queuePostSpacing("post-1", "2026-12-27T14:00:00.000Z")).resolves.toMatchObject({
    xApiEnabled: false,
  });

  fetchMock.mockResolvedValueOnce(
    jsonResponse({ mode: "offline", post: makePost({ status: "published" }) }),
  );
  await expect(
    publishPost("post-1", {
      gate_passed: true,
      read_aloud_confirmed: true,
      human_confirmation_token: "tok-1",
    }),
  ).resolves.toMatchObject({ mode: "offline" });
}

async function exerciseIntroAndBilingualEndpoints() {
  const fetchMock = vi.spyOn(globalThis, "fetch");
  fetchMock.mockResolvedValueOnce(jsonResponse({ pinned: null, versions: [makeIntroVersion()] }));
  await expect(fetchIntros()).resolves.toMatchObject({ versions: [{ id: "intro-1" }] });

  fetchMock.mockResolvedValueOnce(
    jsonResponse({ intro: makeIntroVersion(), validation: { valid: true } }, 201),
  );
  await expect(
    createIntroVersion({
      line1Number: "I'm 29",
      line2Role: "Solo founder",
      line3Splinter: "Learning SQLite at 3am",
      line4Who: "Indie builders",
      durationSec: 120,
    }),
  ).resolves.toMatchObject({ intro: { id: "intro-1" } });

  fetchMock.mockResolvedValueOnce(jsonResponse({ intro: makeIntroVersion({ isPinned: true }) }));
  await expect(pinIntroVersion("intro-1")).resolves.toMatchObject({ intro: { isPinned: true } });

  fetchMock.mockResolvedValueOnce(jsonResponse({ intro: makeIntroVersion({ views: 900 }) }));
  await expect(patchIntroMetrics("intro-1", { views: 900 })).resolves.toMatchObject({
    intro: { views: 900 },
  });

  fetchMock.mockResolvedValueOnce(
    jsonResponse({
      mode: "deterministic_offline",
      rawText: "raw",
      cleanedText: "clean",
      wordDiff: [],
      changesCount: 0,
      preservedHumanMarkers: [],
      notes: [],
      slopAudit: { score: 0, flaggedPhrases: [], hasSlop: false },
    }),
  );
  return cleanBilingualDraft({ rawText: "raw", sourceLanguage: "en", useByok: false });
}

describe("studio-api", () => {
  afterEach(() => vi.restoreAllMocks());

  it("calls all posts, hooks, gate, queue, publish, intro, and bilingual endpoints", async () => {
    await exercisePostEndpoints();
    await exerciseGateAndQueueEndpoints();
    await expect(exerciseIntroAndBilingualEndpoints()).resolves.toMatchObject({
      cleanedText: "clean",
    });
  });

  it("supports fetchPosts with no filters", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch");
    fetchMock.mockResolvedValueOnce(jsonResponse({ posts: [] }));
    await expect(fetchPosts()).resolves.toStrictEqual({ posts: [] });
  });
});

describe("studio-state helpers", () => {
  it("handles draft conversion, line extraction/replacement, timer formatting, and intent URLs", () => {
    expect(buildEmptyDraft().hooks).toHaveLength(5);
    const loaded = draftFromPost(makePost({ splitLinkReply: "https://example.com" }), [
      {
        id: "h1",
        postId: "post-1",
        slot: 2,
        text: "Second hook",
        archetype: "uncomfortable_number",
        selected: true,
        redTeamNotes: null,
      },
    ]);
    expect(loaded.replyText).toBe("https://example.com");
    expect(loaded.replyIsSplitLink).toBe(true);
    expect(loaded.hooks[1]?.selected).toBe(true);
    expect(extractFirstTwoLines("Line one\n\nLine two\nLine three")).toStrictEqual({
      line1: "Line one",
      line2: "Line two",
    });
    expect(extractFirstTwoLines("   ")).toStrictEqual({ line1: "", line2: "" });
    expect(replaceFirstLine("Old\nRest", "New")).toBe("New\nRest");
    expect(replaceFirstLine("  ", "Fresh")).toBe("Fresh");
    expect(formatMmSs(600)).toBe("10:00");
    expect(formatMmSs(-5)).toBe("00:00");
    expect(buildIntentTweetUrl("Hello world")).toBe("https://x.com/intent/tweet?text=Hello+world");
  });

  it("generates upcoming availability window options and handles clipboard writes safely", async () => {
    const now = new Date(2026, 11, 27, 15, 0, 0, 0).getTime();
    const slots = buildAvailabilitySlotOptions(
      [{ label: "Morning", startTime: "09:30", durationMinutes: 120 }],
      now,
    );
    expect(slots.length).toBeGreaterThan(0);
    expect(slots[0]?.label).toContain("Morning");
    expect(buildAvailabilitySlotOptions([], now)).toHaveLength(4);

    const writeText = mockClipboard();
    await expect(copyTextToClipboard("hello")).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledWith("hello");
  });
});
