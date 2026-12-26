import { HOUR_MS } from "./resurrection.js";

const MINUTE_MS = 60_000;

export const FOR_YOU_TTL_HOURS = 48;
export const AUDITION_MAX_FOLLOWERS = 50_000;
export const AUDITION_MAX_AGE_HOURS = 2;
export const AUDITION_MAX_HOME_VIEWS = 200;
export const AUDITION_TARGET_FEED_POSITION = 16;

export const SELF_COMPETITION_MULTIPLIERS = [1, 0.63, 0.44, 0.25] as const;
export const DEFAULT_SELF_COMPETITION_WINDOW_MINUTES = 120;

export interface ForYouTtlStatus {
  readonly ttlExpiresAtMs: number;
  readonly elapsedHours: number;
  readonly remainingHours: number;
  readonly remainingMs: number;
  readonly percentElapsed: number;
  readonly isExpired: boolean;
}

export type AuditionPostKind = "original" | "reply" | "repost" | "quote";

export interface SmallAccountAuditionInput {
  readonly followerCount: number;
  readonly postKind: AuditionPostKind;
  readonly publishedAtMs: number;
  readonly homeFeedViews: number;
  readonly likes?: number;
}

export type SmallAccountAuditionState =
  | "active"
  | "graduated_views"
  | "expired_window"
  | "ineligible_account_size"
  | "ineligible_post_kind";

export interface SmallAccountAuditionStatus {
  readonly state: SmallAccountAuditionState;
  readonly eligible: boolean;
  readonly targetFeedPosition: number;
  readonly ageHours: number;
  readonly remainingWindowMs: number;
  readonly remainingViewsToCap: number;
  readonly likeToViewRate: number;
  readonly checks: {
    readonly isOriginal: boolean;
    readonly isSmallAccount: boolean;
    readonly isWithinWindow: boolean;
    readonly isUnderViewCap: boolean;
  };
}

export interface SelfCompetitionSlot {
  readonly postIndex: number;
  readonly publishedAtMs: number;
  readonly slotInWindow: number;
  readonly scoreMultiplier: number;
  readonly effectiveScorePercent: number;
  readonly hasSelfCompetition: boolean;
}

export interface SelfCompetitionAnalysis {
  readonly windowMinutes: number;
  readonly slots: readonly SelfCompetitionSlot[];
  readonly competingPostsCount: number;
  readonly averageScoreMultiplier: number;
  readonly recommendedNextFullScoreAtMs: number | undefined;
}

export function calculateForYouTtl(publishedAtMs: number, nowMs: number): ForYouTtlStatus {
  const ttlMs = FOR_YOU_TTL_HOURS * HOUR_MS;
  const ttlExpiresAtMs = publishedAtMs + ttlMs;
  const elapsedMs = Math.max(0, nowMs - publishedAtMs);
  const remainingMs = Math.max(0, ttlExpiresAtMs - nowMs);

  return {
    ttlExpiresAtMs,
    elapsedHours: elapsedMs / HOUR_MS,
    remainingHours: remainingMs / HOUR_MS,
    remainingMs,
    percentElapsed: Math.min(100, (elapsedMs / ttlMs) * 100),
    isExpired: elapsedMs >= ttlMs,
  };
}

function resolveAuditionState(checks: {
  readonly isOriginal: boolean;
  readonly isSmallAccount: boolean;
  readonly isWithinWindow: boolean;
  readonly isUnderViewCap: boolean;
}): SmallAccountAuditionState {
  if (!checks.isOriginal) {
    return "ineligible_post_kind";
  }
  if (!checks.isSmallAccount) {
    return "ineligible_account_size";
  }
  if (!checks.isWithinWindow) {
    return "expired_window";
  }
  return checks.isUnderViewCap ? "active" : "graduated_views";
}

export function evaluateSmallAccountAudition(
  input: SmallAccountAuditionInput,
  nowMs: number,
): SmallAccountAuditionStatus {
  const windowMs = AUDITION_MAX_AGE_HOURS * HOUR_MS;
  const elapsedMs = Math.max(0, nowMs - input.publishedAtMs);
  const checks = {
    isOriginal: input.postKind === "original",
    isSmallAccount: input.followerCount <= AUDITION_MAX_FOLLOWERS,
    isWithinWindow: nowMs >= input.publishedAtMs && elapsedMs < windowMs,
    isUnderViewCap: input.homeFeedViews < AUDITION_MAX_HOME_VIEWS,
  };
  const state = resolveAuditionState(checks);
  const likes = input.likes ?? 0;

  return {
    state,
    eligible: state === "active",
    targetFeedPosition: AUDITION_TARGET_FEED_POSITION,
    ageHours: elapsedMs / HOUR_MS,
    remainingWindowMs: Math.max(0, windowMs - elapsedMs),
    remainingViewsToCap: Math.max(0, AUDITION_MAX_HOME_VIEWS - input.homeFeedViews),
    likeToViewRate: input.homeFeedViews > 0 ? likes / input.homeFeedViews : 0,
    checks,
  };
}

export function getSelfCompetitionMultiplier(slotInWindow: number): number {
  if (!Number.isInteger(slotInWindow) || slotInWindow < 1) {
    throw new RangeError("slotInWindow must be an integer >= 1");
  }
  const index = Math.min(slotInWindow - 1, SELF_COMPETITION_MULTIPLIERS.length - 1);
  return SELF_COMPETITION_MULTIPLIERS[index] ?? 0.25;
}

function assignSelfCompetitionSlots(
  sortedTimestamps: readonly number[],
  windowMs: number,
): readonly SelfCompetitionSlot[] {
  const slots: SelfCompetitionSlot[] = [];
  let windowStartIndex = 0;

  for (const [index, timestamp] of sortedTimestamps.entries()) {
    while (windowStartIndex < index) {
      const earliestTimestamp = sortedTimestamps[windowStartIndex];
      if (earliestTimestamp === undefined || timestamp - earliestTimestamp < windowMs) {
        break;
      }
      windowStartIndex += 1;
    }

    const slotInWindow = index - windowStartIndex + 1;
    const scoreMultiplier = getSelfCompetitionMultiplier(slotInWindow);
    slots.push({
      postIndex: index + 1,
      publishedAtMs: timestamp,
      slotInWindow,
      scoreMultiplier,
      effectiveScorePercent: Math.round(scoreMultiplier * 100),
      hasSelfCompetition: slotInWindow > 1,
    });
  }

  return slots;
}

export function evaluateSelfCompetitionSpacing(
  postTimestampsMs: readonly number[],
  options: { readonly windowMinutes?: number } = {},
): SelfCompetitionAnalysis {
  const windowMinutes = options.windowMinutes ?? DEFAULT_SELF_COMPETITION_WINDOW_MINUTES;
  if (windowMinutes <= 0) {
    throw new RangeError("windowMinutes must be > 0");
  }
  const windowMs = windowMinutes * MINUTE_MS;
  const sorted = postTimestampsMs.toSorted((left, right) => left - right);
  const slots = assignSelfCompetitionSlots(sorted, windowMs);
  const lastPostTimestampMs = sorted.at(-1);

  let competingPostsCount = 0;
  let totalMultiplier = 0;
  for (const slot of slots) {
    if (slot.hasSelfCompetition) {
      competingPostsCount += 1;
    }
    totalMultiplier += slot.scoreMultiplier;
  }

  return {
    windowMinutes,
    slots,
    competingPostsCount,
    averageScoreMultiplier: slots.length > 0 ? totalMultiplier / slots.length : 1,
    recommendedNextFullScoreAtMs:
      lastPostTimestampMs === undefined ? undefined : lastPostTimestampMs + windowMs,
  };
}

export function suggestSpacedPostTimes(
  postCount: number,
  firstPostAtMs: number,
  spacingMinutes: number = DEFAULT_SELF_COMPETITION_WINDOW_MINUTES,
): readonly number[] {
  if (!Number.isInteger(postCount) || postCount < 0) {
    throw new RangeError("postCount must be an integer >= 0");
  }
  if (spacingMinutes <= 0) {
    throw new RangeError("spacingMinutes must be > 0");
  }
  const spacingMs = spacingMinutes * MINUTE_MS;
  const schedule: number[] = [];
  for (let index = 0; index < postCount; index += 1) {
    schedule.push(firstPostAtMs + index * spacingMs);
  }
  return schedule;
}
