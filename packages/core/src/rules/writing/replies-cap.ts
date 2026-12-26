export const REPLY_CAP_WARNING = 65;
export const REPLY_CAP_HARD_LIMIT = 80;

export const REPLY_WEIGHT_ORDINARY = 5;
export const REPLY_WEIGHT_MUTUAL = 20;
export const MUTUAL_REPLY_MULTIPLIER = 4;

export const DEFAULT_MIN_DWELL_MS = 20_000;
export const DEFAULT_BURST_WINDOW_MS = 120_000;
export const DEFAULT_BURST_MAX_REPLIES = 5;

export type ReplyCapStatus = "ok" | "amber" | "friction";

export interface ReplyCapEvaluation {
  readonly count: number;
  readonly limit: number;
  readonly warningThreshold: number;
  readonly remaining: number;
  readonly status: ReplyCapStatus;
  readonly frictionRequired: boolean;
  readonly message: string;
}

export type ReplyPaceStatus = "ok" | "too_fast" | "burst";

export interface ReplyPaceOptions {
  readonly minDwellMs?: number;
  readonly burstWindowMs?: number;
  readonly maxRepliesInBurstWindow?: number;
}

export interface ReplyPaceEvaluation {
  readonly status: ReplyPaceStatus;
  readonly secondsSinceLastReply: number | null;
  readonly repliesInWindow: number;
  readonly cooldownMs: number;
  readonly message: string;
}

export interface ReplyPriorityCandidate {
  readonly id: string;
  readonly handle: string;
  readonly isMutual: boolean;
  readonly isWithinAuditionWindow?: boolean;
  readonly isRecurringRegular?: boolean;
  readonly askedQuestion?: boolean;
  readonly ageMinutes?: number;
}

export interface ScoredReplyCandidate extends ReplyPriorityCandidate {
  readonly baseWeight: number;
  readonly mutualMultiplier: number;
  readonly priorityScore: number;
  readonly reasons: readonly string[];
}

export function evaluateReplyCap(dailyCount: number): ReplyCapEvaluation {
  const count = Math.max(0, Math.floor(dailyCount));
  const remaining = Math.max(0, REPLY_CAP_HARD_LIMIT - count);

  if (count >= REPLY_CAP_HARD_LIMIT) {
    return {
      count,
      limit: REPLY_CAP_HARD_LIMIT,
      warningThreshold: REPLY_CAP_WARNING,
      remaining: 0,
      status: "friction",
      frictionRequired: true,
      message: `Daily reply cap reached (${String(count)}/${String(REPLY_CAP_HARD_LIMIT)}). Stop replying today to avoid X's anti-spam shadowban.`,
    };
  }

  if (count >= REPLY_CAP_WARNING) {
    return {
      count,
      limit: REPLY_CAP_HARD_LIMIT,
      warningThreshold: REPLY_CAP_WARNING,
      remaining,
      status: "amber",
      frictionRequired: false,
      message: `Approaching daily reply cap (${String(count)}/${String(REPLY_CAP_HARD_LIMIT)}). ${String(remaining)} left — save them for mutuals and your 2h audition window.`,
    };
  }

  return {
    count,
    limit: REPLY_CAP_HARD_LIMIT,
    warningThreshold: REPLY_CAP_WARNING,
    remaining,
    status: "ok",
    frictionRequired: false,
    message: `${String(count)}/${String(REPLY_CAP_HARD_LIMIT)} replies today (${String(remaining)} remaining).`,
  };
}

function buildPaceResult(
  past: readonly number[],
  nowMs: number,
  minDwellMs: number,
  burstWindowMs: number,
  maxRepliesInBurstWindow: number,
): ReplyPaceEvaluation {
  const lastTimestamp = past.at(-1) ?? nowMs;
  const elapsedMs = Math.max(0, nowMs - lastTimestamp);
  const secondsSinceLastReply = Math.floor(elapsedMs / 1000);
  const windowStart = nowMs - burstWindowMs;
  const repliesInWindow = past.filter((ts) => ts >= windowStart).length;

  if (repliesInWindow >= maxRepliesInBurstWindow) {
    const oldestInWindow = past.find((ts) => ts >= windowStart) ?? lastTimestamp;
    return {
      status: "burst",
      secondsSinceLastReply,
      repliesInWindow,
      cooldownMs: Math.max(minDwellMs, oldestInWindow + burstWindowMs - nowMs),
      message: `Burst pace detected (${String(repliesInWindow)} replies in ${String(Math.round(burstWindowMs / 1000))}s). Slow down and read the full post before replying.`,
    };
  }
  if (elapsedMs < minDwellMs) {
    return {
      status: "too_fast",
      secondsSinceLastReply,
      repliesInWindow,
      cooldownMs: minDwellMs - elapsedMs,
      message: `Too fast (${String(secondsSinceLastReply)}s since last reply). Read to the end before you open your mouth.`,
    };
  }
  return {
    status: "ok",
    secondsSinceLastReply,
    repliesInWindow,
    cooldownMs: 0,
    message: "Reading pace looks human and steady.",
  };
}

export function checkReplyPace(
  timestampsMs: readonly number[],
  nowMs: number,
  options: ReplyPaceOptions = {},
): ReplyPaceEvaluation {
  const minDwellMs = options.minDwellMs ?? DEFAULT_MIN_DWELL_MS;
  const burstWindowMs = options.burstWindowMs ?? DEFAULT_BURST_WINDOW_MS;
  const maxRepliesInBurstWindow = options.maxRepliesInBurstWindow ?? DEFAULT_BURST_MAX_REPLIES;

  const past = timestampsMs
    .filter((ts) => Number.isFinite(ts) && ts <= nowMs)
    .toSorted((left, right) => left - right);

  if (past.length === 0) {
    return {
      status: "ok",
      secondsSinceLastReply: null,
      repliesInWindow: 0,
      cooldownMs: 0,
      message: "Reading pace is clear.",
    };
  }
  return buildPaceResult(past, nowMs, minDwellMs, burstWindowMs, maxRepliesInBurstWindow);
}

export function scoreReplyPriority(candidate: ReplyPriorityCandidate): ScoredReplyCandidate {
  const baseWeight = candidate.isMutual ? REPLY_WEIGHT_MUTUAL : REPLY_WEIGHT_ORDINARY;
  const mutualMultiplier = candidate.isMutual ? MUTUAL_REPLY_MULTIPLIER : 1;
  const reasons: string[] = [
    candidate.isMutual ? "4x mutual-follower reply weight (20 vs 5)" : "Standard reply weight (5)",
  ];

  let priorityScore = baseWeight;
  if (candidate.isWithinAuditionWindow === true) {
    priorityScore += 10;
    reasons.push("Inside active 2-hour audition window (+10)");
  }
  if (candidate.askedQuestion === true) {
    priorityScore += 6;
    reasons.push("Asked a direct question (+6)");
  }
  if (candidate.isRecurringRegular === true) {
    priorityScore += 5;
    reasons.push("Recurring regular — audience is made of names (+5)");
  }
  if (
    candidate.ageMinutes !== undefined &&
    candidate.ageMinutes >= 0 &&
    candidate.ageMinutes <= 30
  ) {
    priorityScore += 4;
    reasons.push("Fresh reply <=30m old (+4)");
  }

  return { ...candidate, baseWeight, mutualMultiplier, priorityScore, reasons };
}

export function rankReplyTargets(
  candidates: readonly ReplyPriorityCandidate[],
): ScoredReplyCandidate[] {
  return candidates
    .map((candidate) => scoreReplyPriority(candidate))
    .toSorted((left, right) => {
      if (right.priorityScore !== left.priorityScore) {
        return right.priorityScore - left.priorityScore;
      }
      if (left.isMutual !== right.isMutual) {
        return left.isMutual ? -1 : 1;
      }
      const leftAge = left.ageMinutes ?? Number.POSITIVE_INFINITY;
      const rightAge = right.ageMinutes ?? Number.POSITIVE_INFINITY;
      if (leftAge !== rightAge) {
        return leftAge - rightAge;
      }
      return left.id.localeCompare(right.id);
    });
}
