export const HOUR_MS = 3_600_000;
export const DAY_MS = 24 * HOUR_MS;

export const RESURRECTION_MIN_AGE_HOURS = 48;
export const RESURRECTION_MAX_VIEWS = 2_000;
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
}

export type ResurrectionRejectionReason =
  | "gate_not_passed"
  | "already_resurrected"
  | "ttl_not_expired"
  | "views_at_or_above_threshold";

export type ResurrectionWindowStatus = "upcoming" | "ready_now" | "overdue";

export interface ResurrectionEvaluation {
  readonly postId: string;
  readonly eligible: boolean;
  readonly reason: "eligible" | ResurrectionRejectionReason;
  readonly ageHours: number;
  readonly retryWindowStartMs: number;
  readonly retryWindowEndMs: number;
  readonly retryWindowStatus: ResurrectionWindowStatus;
  readonly recommendedAction: string;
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

function resolveRejection(
  post: ResurrectionPostInput,
  ageHours: number,
): { readonly reason: ResurrectionRejectionReason; readonly action: string } | undefined {
  if (!post.gatePassed) {
    return {
      reason: "gate_not_passed",
      action: "Skip resurrection: post did not pass the 5-Check Publish Gate.",
    };
  }
  if (post.alreadyResurrected === true) {
    return {
      reason: "already_resurrected",
      action: "Already given a second chance; move to a new angle or topic.",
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

export function evaluateResurrectionCandidate(
  post: ResurrectionPostInput,
  nowMs: number,
): ResurrectionEvaluation {
  const ageHours = (nowMs - post.publishedAtMs) / HOUR_MS;
  const retryWindowStartMs = post.publishedAtMs + RESURRECTION_RETRY_WINDOW_DAYS.min * DAY_MS;
  const retryWindowEndMs = post.publishedAtMs + RESURRECTION_RETRY_WINDOW_DAYS.max * DAY_MS;
  const retryWindowStatus = getRetryWindowStatus(nowMs, retryWindowStartMs, retryWindowEndMs);
  const rejection = resolveRejection(post, ageHours);

  if (rejection !== undefined) {
    return {
      postId: post.id,
      eligible: false,
      reason: rejection.reason,
      ageHours,
      retryWindowStartMs,
      retryWindowEndMs,
      retryWindowStatus,
      recommendedAction: rejection.action,
    };
  }

  return {
    postId: post.id,
    eligible: true,
    reason: "eligible",
    ageHours,
    retryWindowStartMs,
    retryWindowEndMs,
    retryWindowStatus,
    recommendedAction:
      retryWindowStatus === "upcoming"
        ? "Queue for 7-14 day verbatim or single-variable hook retry."
        : "Ready for second-chance retry: repost verbatim or with one sharper first line.",
  };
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
