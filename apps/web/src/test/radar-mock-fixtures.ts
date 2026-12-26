import type { CriticTriageBucket, ReplyCapStatus } from "@x-guru/core";
import type { AudienceCrmContactDto, RadarPostDto, ReplyLogEntryDto } from "../lib";
import { makeLiveSnapshot } from "./test-helpers";

export interface RadarMockOpts {
  readonly xApiEnabled?: boolean;
  readonly initialReplyCount?: number;
  readonly initialCapStatus?: ReplyCapStatus;
  readonly isSuspiciousBurst?: boolean;
  readonly failLoadOnce?: boolean;
  readonly failMovingTrainsSync?: boolean;
  readonly withPublishedPost?: boolean;
  readonly withActiveAudition?: boolean;
}

export interface RadarMockState {
  replies: ReplyLogEntryDto[];
  contacts: AudienceCrmContactDto[];
  posts: RadarPostDto[];
  replyCount: number;
  capStatus: ReplyCapStatus;
  failOnce: boolean;
}

export const str = (v: unknown, fallback = ""): string => (typeof v === "string" ? v : fallback);

export function parseBucket(v: unknown): CriticTriageBucket | null {
  if (v === "funny" || v === "precise" || v === "mute") {
    return v;
  }
  return null;
}

export function makeDefaultContacts(): AudienceCrmContactDto[] {
  return [
    {
      id: "crm-1",
      handle: "maya_ships",
      displayName: "Maya",
      isMutual: true,
      isDailyReplyTarget: true,
      topicPillarId: null,
      interactionsCount: 4,
      buildingWhatNotes: "Shipping a local-first notes engine",
      lastInteractionAt: "2026-12-26T09:00:00.000Z",
      lastZeroPitchDmAt: null,
      createdAt: "2026-12-20T09:00:00.000Z",
      updatedAt: "2026-12-26T09:00:00.000Z",
    },
    {
      id: "crm-2",
      handle: "dan_metrics",
      displayName: "Dan",
      isMutual: false,
      isDailyReplyTarget: false,
      topicPillarId: null,
      interactionsCount: 1,
      buildingWhatNotes: "Testing Stripe billing cohorts",
      lastInteractionAt: "2026-12-25T09:00:00.000Z",
      lastZeroPitchDmAt: null,
      createdAt: "2026-12-21T09:00:00.000Z",
      updatedAt: "2026-12-25T09:00:00.000Z",
    },
    {
      id: "crm-3",
      handle: "user_777",
      displayName: "Synced Mutual",
      isMutual: true,
      isDailyReplyTarget: false,
      topicPillarId: null,
      interactionsCount: 1,
      buildingWhatNotes: "Building local benchmarks",
      lastInteractionAt: "2026-12-26T08:00:00.000Z",
      lastZeroPitchDmAt: null,
      createdAt: "2026-12-21T09:00:00.000Z",
      updatedAt: "2026-12-26T08:00:00.000Z",
    },
  ];
}

export function makeDefaultPosts(nowMs: number): RadarPostDto[] {
  return [
    {
      id: "post-20h",
      kind: "quote",
      status: "published",
      body: "Shipping daily beat planning quarterly by 4x on our small repo.",
      deliberateOmission: "The exception we cut: migration days still need a checklist.",
      quotedXPostId: null,
      xPostId: "2134111191274328459",
      views: 640,
      likes: 28,
      replies: 9,
      bookmarks: 4,
      publishedAt: new Date(nowMs - 20 * 3_600_000).toISOString(),
      auditionEndsAt: null,
    },
    {
      id: "post-48h-old",
      kind: "quote",
      status: "published",
      body: "Old quote from two days ago that should stay outside the 18-24h window.",
      deliberateOmission: "Old omission",
      quotedXPostId: null,
      xPostId: null,
      views: 900,
      likes: 30,
      replies: 5,
      bookmarks: 2,
      publishedAt: new Date(nowMs - 48 * 3_600_000).toISOString(),
      auditionEndsAt: null,
    },
  ];
}

export function buildRepliesSummary(state: RadarMockState, isSuspiciousBurst: boolean) {
  return {
    replyDate: "2026-12-26",
    count: state.replyCount,
    capStatus: state.capStatus,
    evaluation: {
      count: state.replyCount,
      remaining: Math.max(0, 80 - state.replyCount),
      status: state.capStatus,
      frictionRequired: state.capStatus === "friction",
      message: state.capStatus === "friction" ? "80/day cap reached." : "Under cap.",
    },
    pace: {
      status: isSuspiciousBurst ? "burst" : "ok",
      repliesInWindow: isSuspiciousBurst ? 8 : 1,
      cooldownMs: isSuspiciousBurst ? 12_000 : 0,
      message: isSuspiciousBurst
        ? "Burst reply speed detected — slow down and read."
        : "Human pace — keep reading to the end.",
    },
    replies: state.replies,
  };
}

export function buildLiveOverride(opts: RadarMockOpts, state: RadarMockState, nowMs: number) {
  const activeAuditions =
    opts.withActiveAudition === true
      ? [
          {
            postId: "post-20h",
            bodyPreview: "Active audition post",
            publishedAt: new Date(nowMs - 30 * 60_000).toISOString(),
            auditionEndsAt: new Date(nowMs + 90 * 60_000).toISOString(),
            views: 92,
            audition: {
              state: "active" as const,
              eligible: true,
              targetFeedPosition: 10 as const,
              ageHours: 0.5,
              remainingWindowMs: 90 * 60_000,
              remainingViewsToCap: 108,
              likeToViewRate: 0.06,
              checks: {
                isOriginal: true,
                isSmallAccount: true,
                isWithinWindow: true,
                isUnderViewCap: true,
              },
            },
          },
        ]
      : [];
  return makeLiveSnapshot({
    xApiEnabled: opts.xApiEnabled === true,
    activeAuditions,
    dailyReplyCap: { replyDate: "2026-12-26", count: state.replyCount, capStatus: state.capStatus },
  });
}
