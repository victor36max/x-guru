export const STALL_WAIT_DAYS = 7;
export const STALL_REQUIRED_NEW_TOPIC_TESTS = 3;
export const FOLLOWS_PER_1M_DECAY_THRESHOLD = 0.3;
export const FOLLOWS_PER_1M_DECAY_WINDOW_DAYS = 14;
export const ENGAGEMENT_POD_RULE =
  'X\'s algorithm gives likes from opening a post via a direct link (group chats / engagement pods) "no ranking impact" — only likes from inside the Home feed count.';
export const ENGAGEMENT_POD_RECOMMENDATION =
  "Stop dropping live post links into engagement pods or group chats. Use peer chats only to pre-test 3 hooks before posting.";

export interface StallTopicTest {
  readonly topic: string;
  readonly postCount: number;
  readonly medianViews: number;
  readonly succeeded: boolean;
}

export interface StallDiagnosisInput {
  readonly lockedShape: string;
  readonly daysSinceStallDetected: number;
  readonly previousTwoWeekImpressions: number;
  readonly previousTwoWeekFollows: number;
  readonly currentTwoWeekImpressions: number;
  readonly currentTwoWeekFollows: number;
  readonly newTopicTests: readonly StallTopicTest[];
  readonly viewsStalled?: boolean;
  readonly directLinkLikesSuspected?: boolean;
  readonly earlyLikesFollowedByFlatline?: boolean;
}

export type StallDiagnosisState =
  | "healthy"
  | "wait_and_observe"
  | "lock_shape_test_topics"
  | "recovered_topic_refresh"
  | "change_shape";

export interface StallDiagnosisResult {
  readonly state: StallDiagnosisState;
  readonly lockedShape: string;
  readonly previousFollowsPer1M: number;
  readonly currentFollowsPer1M: number;
  readonly followsPer1MDecayRate: number;
  readonly isFollowsPer1MDecaying: boolean;
  readonly waitDaysRemaining: number;
  readonly failedTopicTestsCount: number;
  readonly remainingTopicTests: number;
  readonly canChangeShape: boolean;
  readonly nextAction: string;
  readonly engagementPodWarning: string | null;
}

interface StallTransition {
  readonly state: StallDiagnosisState;
  readonly waitDaysRemaining: number;
  readonly remainingTopicTests: number;
  readonly canChangeShape: boolean;
  readonly nextAction: string;
}

function buildTransition(
  state: StallDiagnosisState,
  waitDaysRemaining: number,
  remainingTopicTests: number,
  canChangeShape: boolean,
  nextAction: string,
): StallTransition {
  return { state, waitDaysRemaining, remainingTopicTests, canChangeShape, nextAction };
}

interface StallTransitionParams {
  readonly lockedShape: string;
  readonly hasStallSignal: boolean;
  readonly daysSinceStallDetected: number;
  readonly latestTopicSucceeded: boolean;
  readonly consecutiveFailures: number;
  readonly totalTopicTests: number;
}

function resolveStallTransition(params: StallTransitionParams): StallTransition {
  const waitDays = Math.max(0, STALL_WAIT_DAYS - params.daysSinceStallDetected);
  const remainingTests = Math.max(0, STALL_REQUIRED_NEW_TOPIC_TESTS - params.consecutiveFailures);

  if (!params.hasStallSignal && params.totalTopicTests === 0) {
    return buildTransition(
      "healthy",
      0,
      STALL_REQUIRED_NEW_TOPIC_TESTS,
      false,
      "Format and topic fit are healthy. Keep riding your winning shape.",
    );
  }
  if (params.latestTopicSucceeded) {
    return buildTransition(
      "recovered_topic_refresh",
      0,
      0,
      false,
      `Topic fatigue confirmed and resolved: keep shape "${params.lockedShape}" and scale the winning new topic.`,
    );
  }
  if (params.daysSinceStallDetected < STALL_WAIT_DAYS) {
    return buildTransition(
      "wait_and_observe",
      waitDays,
      remainingTests,
      false,
      `Wait ${String(waitDays)} more day(s) before changing variables (7-day stabilization window).`,
    );
  }
  if (params.consecutiveFailures < STALL_REQUIRED_NEW_TOPIC_TESTS) {
    return buildTransition(
      "lock_shape_test_topics",
      0,
      remainingTests,
      false,
      `Keep shape "${params.lockedShape}" locked and test ${String(remainingTests)} more new topic(s). Change only one variable at a time.`,
    );
  }
  return buildTransition(
    "change_shape",
    0,
    0,
    true,
    `All ${String(STALL_REQUIRED_NEW_TOPIC_TESTS)} consecutive new topics died in "${params.lockedShape}". Format fatigue confirmed — switch to a new candidate shape while keeping your topics steady.`,
  );
}

function computeFollowsPer1M(impressions: number, follows: number): number {
  return impressions > 0 ? (follows / impressions) * 1_000_000 : 0;
}

function countConsecutiveFailedTopics(tests: readonly StallTopicTest[]): number {
  let failed = 0;
  for (const test of tests) {
    failed = test.succeeded ? 0 : failed + 1;
  }
  return failed;
}

export function evaluateStallDiagnosis(input: StallDiagnosisInput): StallDiagnosisResult {
  const previousFollowsPer1M = computeFollowsPer1M(
    input.previousTwoWeekImpressions,
    input.previousTwoWeekFollows,
  );
  const currentFollowsPer1M = computeFollowsPer1M(
    input.currentTwoWeekImpressions,
    input.currentTwoWeekFollows,
  );
  const followsPer1MDecayRate =
    previousFollowsPer1M > 0
      ? (previousFollowsPer1M - currentFollowsPer1M) / previousFollowsPer1M
      : 0;
  const isFollowsPer1MDecaying =
    previousFollowsPer1M > 0 && followsPer1MDecayRate > FOLLOWS_PER_1M_DECAY_THRESHOLD;
  const failedTopicTestsCount = countConsecutiveFailedTopics(input.newTopicTests);
  const latestTopicSucceeded = input.newTopicTests.at(-1)?.succeeded === true;
  const transition = resolveStallTransition({
    lockedShape: input.lockedShape,
    hasStallSignal: isFollowsPer1MDecaying || input.viewsStalled === true,
    daysSinceStallDetected: input.daysSinceStallDetected,
    latestTopicSucceeded,
    consecutiveFailures: failedTopicTestsCount,
    totalTopicTests: input.newTopicTests.length,
  });
  const engagementPodWarning =
    input.directLinkLikesSuspected === true || input.earlyLikesFollowedByFlatline === true
      ? `${ENGAGEMENT_POD_RULE} ${ENGAGEMENT_POD_RECOMMENDATION}`
      : null;

  return {
    ...transition,
    lockedShape: input.lockedShape,
    previousFollowsPer1M,
    currentFollowsPer1M,
    followsPer1MDecayRate,
    isFollowsPer1MDecaying,
    failedTopicTestsCount,
    engagementPodWarning,
  };
}
