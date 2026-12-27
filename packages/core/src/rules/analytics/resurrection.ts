export const HOUR_MS = 3_600_000;
export const DAY_MS = 24 * HOUR_MS;

export const RESURRECTION_MIN_AGE_HOURS = 48;
export const RESURRECTION_MAX_VIEWS = 2_000;
export const RESURRECTION_MAX_TRIES = 3;
export const RESURRECTION_COOLDOWN_DAYS = 7;
export const RESURRECTION_RETRY_WINDOW_DAYS = {
  min: 7,
  max: 14,
} as const;

export const TEN_LINE_MANIFESTO = [
  "Most of your posts will die. Plan for it and the deaths stop hurting.",
  "Write four lines about who you are and pin them. Repost them when they fail.",
  "Talk to strangers before you talk to followers. You don't have followers.",
  "Your opinions are boring. Your life isn't.",
  "Make the reader the main character.",
  "The first line is the whole post.",
  "Find one shape that works and change the topic, not the shape.",
  "When something hits, publish a better version the same day.",
  'Ask "why?" and then shut up.',
  "Use AI to find things and to argue with you. Write the words yourself.",
] as const;

export interface ResurrectionPostInput {
  readonly id: string;
  readonly publishedAtMs: number;
  readonly views: number;
  readonly gatePassed: boolean;
  readonly alreadyResurrected?: boolean;
  readonly retryCount?: number;
  readonly nextRetryAtMs?: number | null;
}

export type ResurrectionRejectionReason =
  | "gate_not_passed"
  | "already_resurrected"
  | "max_tries_exhausted"
  | "cooldown_active"
  | "ttl_not_expired"
  | "views_at_or_above_threshold";

export type ResurrectionWindowStatus = "upcoming" | "ready_now" | "overdue";

export interface ResurrectionEvaluation {
  readonly postId: string;
  readonly eligible: boolean;
  readonly reason: "eligible" | ResurrectionRejectionReason;
  readonly ageHours: number;
  readonly attemptNumber: 1 | 2 | 3;
  readonly maxAttempts: typeof RESURRECTION_MAX_TRIES;
  readonly retriesUsed: number;
  readonly retriesRemaining: number;
  readonly cooldownEndsAtMs: number;
  readonly isCoolingDown: boolean;
  readonly retryWindowStartMs: number;
  readonly retryWindowEndMs: number;
  readonly retryWindowStatus: ResurrectionWindowStatus;
  readonly recommendedAction: string;
}

export interface NextRetrySchedule {
  readonly nextRetryCount: number;
  readonly nextRetryAtIso: string;
  readonly exhausted: boolean;
}

export function computeNextRetrySchedule(
  nowMs: number,
  currentRetryCount: number,
): NextRetrySchedule {
  const safeCurrent = Math.max(0, Math.floor(currentRetryCount));
  const nextRetryCount = Math.min(RESURRECTION_MAX_TRIES, safeCurrent + 1);
  return {
    nextRetryCount,
    nextRetryAtIso: new Date(nowMs + RESURRECTION_COOLDOWN_DAYS * DAY_MS).toISOString(),
    exhausted: nextRetryCount >= RESURRECTION_MAX_TRIES,
  };
}

export interface ResurrectionSelectionResult {
  readonly eligible: readonly ResurrectionEvaluation[];
  readonly readyNow: readonly ResurrectionEvaluation[];
  readonly ineligible: readonly ResurrectionEvaluation[];
}

function getRetryWindowStatus(
  nowMs: number,
  retryWindowStartMs: number,
  retryWindowEndMs: number,
): ResurrectionWindowStatus {
  if (nowMs < retryWindowStartMs) {
    return "upcoming";
  }
  if (nowMs <= retryWindowEndMs) {
    return "ready_now";
  }
  return "overdue";
}

function resolveAttemptNumber(retriesUsed: number): 1 | 2 | 3 {
  if (retriesUsed <= 0) {
    return 1;
  }
  if (retriesUsed === 1) {
    return 2;
  }
  return 3;
}

function resolveRejection(
  post: ResurrectionPostInput,
  ageHours: number,
  retriesUsed: number,
  isCoolingDown: boolean,
  cooldownEndsAtMs: number,
  nowMs: number,
): { readonly reason: ResurrectionRejectionReason; readonly action: string } | undefined {
  if (!post.gatePassed) {
    return {
      reason: "gate_not_passed",
      action: "Skip resurrection: post did not pass the 5-Check Publish Gate.",
    };
  }
  if (post.retryCount === undefined && post.alreadyResurrected === true) {
    return {
      reason: "already_resurrected",
      action: "Already given a second chance; move to a new angle or topic.",
    };
  }
  if (retriesUsed >= RESURRECTION_MAX_TRIES) {
    return {
      reason: "max_tries_exhausted",
      action:
        "3/3 tries completed (3-Tries Rule). Archive this idea or test a completely new angle.",
    };
  }
  if (isCoolingDown) {
    const daysLeft = Math.max(1, Math.ceil((cooldownEndsAtMs - nowMs) / DAY_MS));
    return {
      reason: "cooldown_active",
      action: `7-day retry cooldown active (${String(daysLeft)}d remaining before Attempt ${String(resolveAttemptNumber(retriesUsed))}/3).`,
    };
  }
  if (ageHours < RESURRECTION_MIN_AGE_HOURS) {
    return {
      reason: "ttl_not_expired",
      action: "Wait until the 48-hour For You TTL expires before queueing a retry.",
    };
  }
  if (post.views >= RESURRECTION_MAX_VIEWS) {
    return {
      reason: "views_at_or_above_threshold",
      action: "Reached 2,000+ views; iterate via V2 or 1-to-5 multiplier instead.",
    };
  }
  return undefined;
}

function resolveRetryTiming(post: ResurrectionPostInput, nowMs: number) {
  const retriesUsed = Math.max(
    0,
    Math.min(
      RESURRECTION_MAX_TRIES,
      Math.floor(
        post.retryCount ?? (post.alreadyResurrected === true ? RESURRECTION_MAX_TRIES : 0),
      ),
    ),
  );
  const defaultStartMs = post.publishedAtMs + RESURRECTION_RETRY_WINDOW_DAYS.min * DAY_MS;
  const retryWindowStartMs =
    post.nextRetryAtMs !== undefined &&
    post.nextRetryAtMs !== null &&
    Number.isFinite(post.nextRetryAtMs)
      ? post.nextRetryAtMs
      : defaultStartMs;
  const retryWindowEndMs = retryWindowStartMs + RESURRECTION_COOLDOWN_DAYS * DAY_MS;
  return {
    retriesUsed,
    attemptNumber: resolveAttemptNumber(retriesUsed),
    retriesRemaining: Math.max(0, RESURRECTION_MAX_TRIES - retriesUsed),
    cooldownEndsAtMs: retryWindowStartMs,
    isCoolingDown: retriesUsed > 0 && nowMs < retryWindowStartMs,
    retryWindowStartMs,
    retryWindowEndMs,
    retryWindowStatus: getRetryWindowStatus(nowMs, retryWindowStartMs, retryWindowEndMs),
  };
}

export function evaluateResurrectionCandidate(
  post: ResurrectionPostInput,
  nowMs: number,
): ResurrectionEvaluation {
  const ageHours = (nowMs - post.publishedAtMs) / HOUR_MS;
  const t = resolveRetryTiming(post, nowMs);
  const rejection = resolveRejection(
    post,
    ageHours,
    t.retriesUsed,
    t.isCoolingDown,
    t.cooldownEndsAtMs,
    nowMs,
  );
  const base = {
    postId: post.id,
    ageHours,
    maxAttempts: RESURRECTION_MAX_TRIES as typeof RESURRECTION_MAX_TRIES,
    ...t,
  };

  if (rejection !== undefined) {
    return {
      ...base,
      eligible: false,
      reason: rejection.reason,
      recommendedAction: rejection.action,
    };
  }
  const recommendedAction =
    t.retryWindowStatus === "upcoming"
      ? `Attempt ${String(t.attemptNumber)}/3: queue for the 7-day retry window with a fresh first line.`
      : `Attempt ${String(t.attemptNumber)}/3 ready now: rewritten posts start fresh — repost with a sharper first line.`;
  return { ...base, eligible: true, reason: "eligible", recommendedAction };
}

export function selectResurrectionCandidates(
  posts: readonly ResurrectionPostInput[],
  nowMs: number,
): ResurrectionSelectionResult {
  const eligible: ResurrectionEvaluation[] = [];
  const ineligible: ResurrectionEvaluation[] = [];

  for (const post of posts) {
    const evaluation = evaluateResurrectionCandidate(post, nowMs);
    if (evaluation.eligible) {
      eligible.push(evaluation);
    } else {
      ineligible.push(evaluation);
    }
  }

  eligible.sort((left, right) => left.retryWindowStartMs - right.retryWindowStartMs);

  const readyNow = eligible.filter(
    (item) => item.retryWindowStatus === "ready_now" || item.retryWindowStatus === "overdue",
  );

  return { eligible, readyNow, ineligible };
}
