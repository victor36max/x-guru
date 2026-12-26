import { triageCriticComment, validateMovingTrainQuote } from "@x-guru/core";
import { vi } from "vitest";
import type { AudienceCrmContactDto, RadarPostDto, ReplyLogEntryDto } from "../lib";
import {
  type RadarMockOpts,
  type RadarMockState,
  buildLiveOverride,
  buildRepliesSummary,
  makeDefaultContacts,
  makeDefaultPosts,
  parseBucket,
  str,
} from "./radar-mock-fixtures";
import {
  extractUrl,
  jsonResponse,
  makeProfileResponse,
  makeXApiStatus,
  parseJsonBody,
} from "./test-helpers";

function handleLogReply(body: Record<string, unknown>, state: RadarMockState) {
  const bucket = parseBucket(body["criticTriageBucket"]);
  const nowIso = new Date().toISOString();
  const entry: ReplyLogEntryDto = {
    id: `rep-${String(state.replies.length + 1)}`,
    replyDate: "2026-12-26",
    targetHandle: str(body["targetHandle"], "user"),
    targetXPostId: null,
    targetPostUrl: null,
    replyBody: str(body["replyBody"]),
    isMutual: body["isMutual"] === true,
    isStrangerRoom: body["isStrangerRoom"] === true,
    isMovingTrain: body["isMovingTrain"] === true,
    scaffoldUsed: null,
    criticTriageBucket: bucket,
    sourcePostId: null,
    dwellSeconds: 12,
    repliedAt: nowIso,
    createdAt: nowIso,
  };
  state.replies = [entry, ...state.replies];
  if (bucket !== "mute" && bucket !== "precise") {
    state.replyCount += 1;
  }
  return jsonResponse({ reply: entry, dailyCount: state.replyCount, capStatus: state.capStatus });
}

function handleCreatePost(body: Record<string, unknown>, state: RadarMockState) {
  const created: RadarPostDto = {
    id: `post-${String(state.posts.length + 1)}`,
    kind: "quote",
    status: "scratch_24h",
    body: str(body["body"]),
    deliberateOmission:
      typeof body["deliberateOmission"] === "string" ? body["deliberateOmission"] : null,
    quotedXPostId: null,
    xPostId: null,
    views: 0,
    likes: 0,
    replies: 0,
    bookmarks: 0,
    publishedAt: null,
    auditionEndsAt: null,
  };
  state.posts = [created, ...state.posts];
  return jsonResponse({ post: created });
}

function handleMarkPublished(url: string, state: RadarMockState) {
  const postId = decodeURIComponent(url.split("/api/posts/")[1]?.split("/")[0] ?? "");
  const nowIso = new Date().toISOString();
  state.posts = state.posts.map((post) =>
    post.id === postId ? { ...post, status: "published", publishedAt: nowIso } : post,
  );
  const updated = state.posts.find((post) => post.id === postId) ?? state.posts[0];
  return jsonResponse({ post: updated });
}

function handleCrmMutation(
  url: string,
  method: string,
  body: Record<string, unknown>,
  state: RadarMockState,
) {
  if (url.includes("/zero-pitch-dm") && method === "POST") {
    const handle = decodeURIComponent(
      url.split("/api/radar/crm/")[1]?.split("/")[0] ?? "maya_ships",
    );
    const nowIso = new Date().toISOString();
    state.contacts = state.contacts.map((c) =>
      c.handle.toLowerCase() === handle.toLowerCase() ? { ...c, lastZeroPitchDmAt: nowIso } : c,
    );
    const updated =
      state.contacts.find((c) => c.handle.toLowerCase() === handle.toLowerCase()) ??
      state.contacts[0];
    return jsonResponse({ contact: updated });
  }
  if (url.includes("/api/radar/crm") && method === "PUT") {
    const handle = str(body["handle"], "new_user");
    const nowIso = new Date().toISOString();
    const created: AudienceCrmContactDto = {
      id: `crm-${String(state.contacts.length + 1)}`,
      handle,
      displayName: handle,
      isMutual: body["isMutual"] === true,
      isDailyReplyTarget: body["isDailyReplyTarget"] === true,
      topicPillarId: null,
      interactionsCount: 2,
      buildingWhatNotes: str(body["buildingWhatNotes"]),
      lastInteractionAt: nowIso,
      lastZeroPitchDmAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    state.contacts = [created, ...state.contacts];
    return jsonResponse({ contact: created });
  }
  return null;
}

function mockMovingTrainsResponse(opts: RadarMockOpts) {
  if (opts.failMovingTrainsSync === true) {
    return jsonResponse({ ok: false, mode: "live", error: "Daily budget exceeded." });
  }
  return jsonResponse({
    ok: true,
    mode: "live",
    data: [
      {
        id: "9988776655",
        text: "Our $12 coffee experiment beat paid ads by 4x this morning.",
        createdAt: new Date(Date.now() - 25 * 60_000).toISOString(),
        authorId: "u-55",
        conversationId: "9988776655",
        ageMinutes: 25,
        impressions: 4200,
        likes: 112,
        replies: 18,
        reposts: 5,
        quotes: 4,
        bookmarks: 9,
        postUrl: "https://x.com/i/status/9988776655",
      },
    ],
  });
}

function handleXApiMutation(url: string, body: Record<string, unknown>, opts: RadarMockOpts) {
  if (url.includes("/api/xapi/estimate")) {
    return jsonResponse({
      operation: str(body["operation"], "search_moving_trains"),
      estimatedCalls: 1,
      billableCalls: 1,
      cacheHits: 0,
      billableUnits: 1,
      endpoints: ["GET /2/tweets/search/recent"],
      remainingBudget: 9,
      blockedReason: null,
    });
  }
  if (url.includes("/api/xapi/sync/moving-trains")) {
    return mockMovingTrainsResponse(opts);
  }
  if (url.includes("/api/xapi/sync/replies")) {
    return jsonResponse({
      ok: true,
      mode: "live",
      data: [
        {
          id: "rep-x-1",
          authorId: "777",
          text: "Wait how did you measure 4x?",
          createdAt: new Date(Date.now() - 25 * 60_000).toISOString(),
          likes: 3,
        },
      ],
    });
  }
  return null;
}

function handleMutation(
  url: string,
  method: string,
  body: Record<string, unknown>,
  state: RadarMockState,
  opts: RadarMockOpts,
) {
  if (method === "GET") {
    return null;
  }
  if (url.includes("/api/radar/quote-coach")) {
    const validation = validateMovingTrainQuote({
      sourceAgeMinutes: Number(body["sourceAgeMinutes"] ?? 0),
      sourceIsClimbing: body["sourceIsClimbing"] === true,
      topic: str(body["topic"]),
      quoteText: str(body["quoteText"]),
      canStayForFirst20Replies: body["canStayForFirst20Replies"] === true,
    });
    return jsonResponse({ validation, intentUrl: "https://x.com/intent/tweet?text=ok" });
  }
  if (url.includes("/api/radar/replies/log")) {
    return handleLogReply(body, state);
  }
  if (url.includes("/api/radar/triage/classify")) {
    return jsonResponse(
      triageCriticComment({
        text: str(body["commentText"]),
        isAbusiveOverride: body["isAbusiveOverride"] === true,
      }),
    );
  }
  if (url.includes("/api/studio/v2/mine")) {
    return jsonResponse({ clusters: [{ id: "v2-1" }] });
  }
  if (url.includes("/api/posts/") && url.includes("/mark-published")) {
    return handleMarkPublished(url, state);
  }
  if (url.includes("/api/posts")) {
    return handleCreatePost(body, state);
  }
  return handleCrmMutation(url, method, body, state) ?? handleXApiMutation(url, body, opts);
}

function handleGetRequest(url: string, state: RadarMockState, opts: RadarMockOpts, nowMs: number) {
  if (url.includes("/api/radar/replies")) {
    if (state.failOnce) {
      state.failOnce = false;
      return jsonResponse({ error: "db busy" }, 500);
    }
    return jsonResponse(buildRepliesSummary(state, opts.isSuspiciousBurst === true));
  }
  if (url.includes("/api/radar/crm")) {
    return jsonResponse({
      regulars: state.contacts.filter((c) => c.interactionsCount >= 2),
      dailyTargets: state.contacts.filter((c) => c.isDailyReplyTarget),
      allContacts: state.contacts,
    });
  }
  if (url.includes("/api/radar/triage")) {
    return jsonResponse({ items: state.replies.filter((r) => r.criticTriageBucket !== null) });
  }
  if (url.includes("/api/posts")) {
    return jsonResponse({ posts: state.posts.filter((p) => p.status === "published") });
  }
  if (url.includes("/api/profile")) {
    return jsonResponse(makeProfileResponse({ xApiEnabled: opts.xApiEnabled === true }));
  }
  if (url.includes("/api/xapi/status")) {
    return jsonResponse(makeXApiStatus({ xApiEnabled: opts.xApiEnabled === true }));
  }
  return jsonResponse(buildLiveOverride(opts, state, nowMs));
}

export function setupRadarFetchMock(opts: RadarMockOpts = {}) {
  const nowMs = Date.now();
  const state: RadarMockState = {
    replies: [],
    contacts: makeDefaultContacts(),
    posts: opts.withPublishedPost === false ? [] : makeDefaultPosts(nowMs),
    replyCount: opts.initialReplyCount ?? 0,
    capStatus: opts.initialCapStatus ?? "ok",
    failOnce: opts.failLoadOnce === true,
  };
  return vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
    const url = extractUrl(input);
    const method = init?.method ?? "GET";
    const mutationResp = handleMutation(url, method, parseJsonBody(init?.body), state, opts);
    return Promise.resolve(mutationResp ?? handleGetRequest(url, state, opts, nowMs));
  });
}
