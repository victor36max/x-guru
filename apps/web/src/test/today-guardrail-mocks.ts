import { evaluateReplyCap } from "@x-guru/core";
import { vi } from "vitest";
import {
  extractUrl,
  jsonResponse,
  makeLiveSnapshot,
  makeProfileResponse,
  makeQuestListResponse,
  makeTodayResponse,
  makeXApiStatus,
  parseJsonBody,
} from "./test-helpers";

export interface GuardrailMockOpts {
  views?: number;
  secondAuditionViews?: number;
  replyCount?: number;
  paceStatus?: "ok" | "too_fast" | "burst";
  includeBreakouts?: boolean;
  includeSelfQuote?: boolean;
  includeExpiredScratch?: boolean;
  metricsFails?: boolean;
  replyFails?: boolean;
  deleteFails?: boolean;
  currentStage?: "pre_1k" | "1k_10k" | "10k_plus";
}

const SAMPLE_EXPIRED = [
  {
    id: "scratch-old-1",
    body: "Unfinished note older than 24 hours that needs ship-or-trash",
    views: 0,
    likes: 0,
    replies: 0,
    bookmarks: 0,
    publishedAt: null,
  },
];

const SAMPLE_SELF_QUOTE = [
  {
    id: "sq-1",
    body: "Life with babies 0 to 3: 10 concrete rules that actually saved sleep.",
    views: 1850,
    likes: 42,
    replies: 19,
    bookmarks: 88,
    publishedAt: "2026-12-20T10:00:00.000Z",
  },
];

function buildAudition(
  postId: string,
  bodyPreview: string,
  views: number,
  offsetMinutesAgo: number,
) {
  const publishedMs = Date.now() - offsetMinutesAgo * 60_000;
  const endsAt = new Date(publishedMs + 120 * 60_000).toISOString();
  return {
    postId,
    bodyPreview,
    publishedAt: new Date(publishedMs).toISOString(),
    auditionEndsAt: endsAt,
    views,
    audition: {
      state: views >= 200 ? ("graduated_views" as const) : ("active" as const),
      eligible: views < 200,
      targetFeedPosition: 16,
      ageHours: offsetMinutesAgo / 60,
      remainingWindowMs: Math.max(0, 120 - offsetMinutesAgo) * 60_000,
      remainingViewsToCap: Math.max(0, 200 - views),
      likeToViewRate: 0.08,
      checks: {
        isOriginal: true,
        isSmallAccount: true,
        isWithinWindow: true,
        isUnderViewCap: views < 200,
      },
    },
  };
}

function buildBreakouts(include: boolean) {
  if (!include) {
    return [];
  }
  return [
    {
      postId: "post-best-1",
      triggered: true,
      multiplier: 6.4,
      rollingMedianViews: 100,
      elapsedHours: 3.5,
      urgency: "immediate_same_day" as const,
      sameDayDeadlineMs: Date.now() + 10_000,
      steps: ["Answer the first comments.", 'Write down every "you forgot".'],
    },
    {
      postId: "post-second",
      triggered: true,
      multiplier: 5.1,
      rollingMedianViews: 100,
      elapsedHours: 28,
      urgency: "warm_within_48h" as const,
      sameDayDeadlineMs: Date.now(),
      steps: [],
    },
  ];
}

interface GuardrailState {
  viewsByPost: Record<string, number>;
  replyCount: number;
  expiredScratch: typeof SAMPLE_EXPIRED;
}

function resolveGuardrailMutation(
  url: string,
  method: string,
  init: RequestInit | undefined,
  state: GuardrailState,
  opts: GuardrailMockOpts,
): Response | null {
  if (url.includes("/api/posts/") && url.endsWith("/metrics") && method === "PATCH") {
    if (opts.metricsFails === true) {
      return jsonResponse({ error: "Metrics rejected" }, 500);
    }
    const postId = url.split("/api/posts/")[1]?.replace("/metrics", "") ?? "post-aud-1";
    const nextViews = parseJsonBody(init?.body)["views"];
    if (typeof nextViews === "number") {
      state.viewsByPost[postId] = nextViews;
    }
    return jsonResponse({ post: { id: postId } });
  }
  if (url.includes("/api/posts/") && method === "DELETE") {
    if (opts.deleteFails === true) {
      return jsonResponse({ error: "Scratchpad delete denied" }, 500);
    }
    state.expiredScratch = [];
    return jsonResponse({ deleted: true, id: "scratch-old-1" });
  }
  if (url.includes("/api/radar/replies/log") && method === "POST") {
    if (opts.replyFails === true) {
      return jsonResponse({ error: "Reply log failed" }, 500);
    }
    state.replyCount += 1;
    return jsonResponse(
      { dailyCount: state.replyCount, capStatus: evaluateReplyCap(state.replyCount).status },
      201,
    );
  }
  return null;
}

function buildActiveAuditions(state: GuardrailState, opts: GuardrailMockOpts) {
  if (opts.views === -1) {
    return [];
  }
  const items = [
    buildAudition(
      "post-aud-1",
      "Why a 4-line intro beat a 1,500-word essay.",
      state.viewsByPost["post-aud-1"] ?? 118,
      35,
    ),
  ];
  if (opts.secondAuditionViews !== undefined) {
    items.push(
      buildAudition(
        "post-aud-2",
        "Second concurrent post testing 2h self-competition.",
        state.viewsByPost["post-aud-2"] ?? opts.secondAuditionViews,
        15,
      ),
    );
  }
  return items;
}

function buildTodayOrSnapshotResponse(
  url: string,
  state: GuardrailState,
  opts: GuardrailMockOpts,
  breakouts: ReturnType<typeof buildBreakouts>,
): Response {
  const cap = evaluateReplyCap(state.replyCount);
  const live = makeLiveSnapshot({
    activeAuditions: buildActiveAuditions(state, opts),
    breakoutAlerts: breakouts,
    dailyReplyCap: { replyDate: "2026-12-26", count: state.replyCount, capStatus: cap.status },
    expiredScratchCount: state.expiredScratch.length,
  });
  if (url.includes("/api/events/snapshot")) {
    return jsonResponse(live);
  }
  return jsonResponse(
    makeTodayResponse({
      live,
      expiredScratch: state.expiredScratch,
      selfQuoteDue: opts.includeSelfQuote === true ? SAMPLE_SELF_QUOTE : [],
      replyPace: {
        cap,
        pace: {
          status: opts.paceStatus ?? "too_fast",
          secondsSinceLastReply: 8,
          repliesInWindow: 3,
          cooldownMs: 12_000,
          message: "Too fast (8s since last reply). Read to the end before you open your mouth.",
        },
      },
    }),
  );
}

export function setupGuardrailsFetch(opts: GuardrailMockOpts = {}) {
  const breakouts = buildBreakouts(opts.includeBreakouts === true);
  const state: GuardrailState = {
    viewsByPost: {
      "post-aud-1": opts.views ?? 118,
      ...(opts.secondAuditionViews === undefined ? {} : { "post-aud-2": opts.secondAuditionViews }),
    },
    replyCount: opts.replyCount ?? 65,
    expiredScratch: opts.includeExpiredScratch === true ? [...SAMPLE_EXPIRED] : [],
  };

  return vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
    const url = extractUrl(input);
    const method = init?.method ?? "GET";
    if (url.includes("/api/profile")) {
      return Promise.resolve(
        jsonResponse(
          makeProfileResponse({
            followerCount: 67,
            currentStage: opts.currentStage ?? "pre_1k",
          }),
        ),
      );
    }
    if (url.includes("/api/xapi/status")) {
      return Promise.resolve(jsonResponse(makeXApiStatus()));
    }
    if (url.includes("/api/today/quest")) {
      return Promise.resolve(jsonResponse(makeQuestListResponse([1])));
    }
    const mutResp = resolveGuardrailMutation(url, method, init, state, opts);
    return Promise.resolve(mutResp ?? buildTodayOrSnapshotResponse(url, state, opts, breakouts));
  });
}
