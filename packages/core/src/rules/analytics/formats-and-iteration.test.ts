import { expect, test } from "vitest";
import {
  CANDIDATE_SHAPES,
  DAY_MS,
  FIVE_VIRAL_FORMAT_CRITERIA,
  HOUR_MS,
  V2_EXECUTION_STEPS,
  buildTopicShapeMatrix,
  detectWinningShape,
  evaluateSelfQuoteTriggers,
  evaluateStallDiagnosis,
  evaluateV2Breakout,
  type TopicShapeCell,
} from "./index.js";

const T0 = Date.UTC(2026, 10, 29, 18, 0, 0);

const BASE_STALL_DECAY = {
  lockedShape: "quadrant_chart",
  previousTwoWeekImpressions: 1_000_000,
  previousTwoWeekFollows: 1_500,
  currentTwoWeekImpressions: 1_000_000,
  currentTwoWeekFollows: 900,
} as const;

function findMatrixCell(
  cells: readonly TopicShapeCell[],
  topic: string,
  shape: string,
): TopicShapeCell | undefined {
  return cells.find((cell) => cell.topic === topic && cell.shape === shape);
}

test("Ch 10: catalogs 10 candidate shapes and builds 3x10 Topic-vs-Shape matrix", () => {
  expect(CANDIDATE_SHAPES).toHaveLength(10);
  expect(FIVE_VIRAL_FORMAT_CRITERIA).toHaveLength(5);

  const matrix = buildTopicShapeMatrix(
    ["money", "love", "arguing"],
    [
      { id: "p1", topic: "money", shape: "list", views: 4_000 },
      { id: "p2", topic: "money", shape: "list", views: 12_000 },
      { id: "p3", topic: "love", shape: "ranking", views: 8_000 },
    ],
  );
  expect(matrix.totalCellsCount).toBe(30);
  expect(matrix.testedCellsCount).toBe(2);
  expect(matrix.untestedCells).toHaveLength(28);
  expect(matrix.coverageRate).toBeCloseTo(2 / 30, 6);

  const moneyList = findMatrixCell(matrix.cells, "money", "list");
  expect(moneyList?.medianViews).toBe(8_000);
  expect(moneyList?.bestViews).toBe(12_000);
});

test("Ch 10: detects >=3/5 Cover-the-Topics winner and handles non-winner states", () => {
  expect(detectWinningShape([{ id: "1", topic: "a", shape: "list", views: 500 }]).status).toBe(
    "insufficient_data",
  );

  const winner = detectWinningShape([
    { id: "1", topic: "money", shape: "ranking", views: 90_000 },
    { id: "2", topic: "love", shape: "ranking", views: 75_000 },
    { id: "3", topic: "arguing", shape: "ranking", views: 60_000 },
    { id: "4", topic: "money", shape: "list", views: 20_000 },
    { id: "5", topic: "love", shape: "table", views: 15_000 },
    { id: "6", topic: "arguing", shape: "list", views: 200 },
  ]);
  expect(winner.status).toBe("winner_found");
  expect(winner.winningShape).toBe("ranking");
  expect(winner.matchCount).toBe(3);
  expect(winner.seriesTargetCount).toBe(20);

  const mixedPosts = [
    { id: "1", topic: "a", shape: "list", views: 5_000 },
    { id: "2", topic: "b", shape: "ranking", views: 4_000 },
    { id: "3", topic: "c", shape: "table", views: 3_000 },
    { id: "4", topic: "a", shape: "before_after", views: 2_000 },
    { id: "5", topic: "b", shape: "price_breakdown", views: 1_000 },
  ];
  expect(detectWinningShape(mixedPosts, { daysTesting: 7 }).status).toBe("testing_in_progress");
  expect(detectWinningShape(mixedPosts, { daysTesting: 14 }).status).toBe(
    "change_topics_keep_testing",
  );
});

test("Ch 11: triggers V2 at >=5x median across all urgency windows", () => {
  const below = evaluateV2Breakout(
    { id: "v1", views: 4_999, publishedAtMs: T0 },
    1_000,
    T0 + 4 * HOUR_MS,
  );
  expect(below.triggered).toBe(false);
  expect(below.urgency).toBe("not_triggered");

  const sameDay = evaluateV2Breakout(
    { id: "v1", views: 5_000, publishedAtMs: T0 },
    1_000,
    T0 + 14.5 * HOUR_MS,
  );
  expect(sameDay.triggered).toBe(true);
  expect(sameDay.urgency).toBe("immediate_same_day");
  expect(sameDay.steps).toEqual(V2_EXECUTION_STEPS);

  expect(
    evaluateV2Breakout({ id: "v1", views: 6_000, publishedAtMs: T0 }, 1_000, T0 + 30 * HOUR_MS)
      .urgency,
  ).toBe("warm_within_48h");
  expect(
    evaluateV2Breakout({ id: "v1", views: 6_000, publishedAtMs: T0 }, 1_000, T0 + 50 * HOUR_MS)
      .urgency,
  ).toBe("expired_past_48h");
  expect(
    evaluateV2Breakout(
      { id: "v1", views: 6_000, publishedAtMs: T0, v2Published: true },
      1_000,
      T0 + 10 * HOUR_MS,
    ).urgency,
  ).toBe("already_shipped");
});

test("Ch 12 & Ch 14: evaluates next-day (18-24h) and delayed (Day +4..+7) self-quotes", () => {
  const post = { id: "hit", views: 10_000, publishedAtMs: T0 };

  const at20h = evaluateSelfQuoteTriggers(post, 1_000, T0 + 20 * HOUR_MS);
  expect(at20h.nextDayTrigger.due).toBe(true);
  expect(at20h.delayedTrigger.state).toBe("upcoming");

  const atDay6 = evaluateSelfQuoteTriggers(post, 1_000, T0 + 6 * DAY_MS);
  expect(atDay6.nextDayTrigger.state).toBe("missed");
  expect(atDay6.delayedTrigger.due).toBe(true);

  const completed = evaluateSelfQuoteTriggers(
    { ...post, nextDaySelfQuoted: true, delayedSelfQuoted: true },
    1_000,
    T0 + 6 * DAY_MS,
  );
  expect(completed.nextDayTrigger.state).toBe("completed");
  expect(completed.delayedTrigger.state).toBe("completed");

  const low = evaluateSelfQuoteTriggers(
    { id: "small", views: 1_200, publishedAtMs: T0 },
    1_000,
    T0 + 20 * HOUR_MS,
  );
  expect(low.nextDayTrigger.state).toBe("not_eligible");
  expect(low.delayedTrigger.state).toBe("not_eligible");
});

test("Ch 13: Controlled Stall Diagnosis detects >30% Follows/1M decay and 7d wait window", () => {
  const healthy = evaluateStallDiagnosis({
    ...BASE_STALL_DECAY,
    currentTwoWeekFollows: 1_200,
    daysSinceStallDetected: 0,
    newTopicTests: [],
  });
  expect(healthy.state).toBe("healthy");
  expect(healthy.isFollowsPer1MDecaying).toBe(false);

  const waiting = evaluateStallDiagnosis({
    ...BASE_STALL_DECAY,
    daysSinceStallDetected: 4,
    newTopicTests: [],
  });
  expect(waiting.isFollowsPer1MDecaying).toBe(true);
  expect(waiting.followsPer1MDecayRate).toBeCloseTo(0.4, 6);
  expect(waiting.state).toBe("wait_and_observe");
  expect(waiting.waitDaysRemaining).toBe(3);
});

test("Ch 13: Controlled Stall Diagnosis locks shape for 3 topic tests before changing shape", () => {
  const testing = evaluateStallDiagnosis({
    ...BASE_STALL_DECAY,
    daysSinceStallDetected: 7,
    newTopicTests: [{ topic: "cars", postCount: 3, medianViews: 700, succeeded: false }],
  });
  expect(testing.state).toBe("lock_shape_test_topics");
  expect(testing.remainingTopicTests).toBe(2);
  expect(testing.canChangeShape).toBe(false);

  const recovered = evaluateStallDiagnosis({
    ...BASE_STALL_DECAY,
    daysSinceStallDetected: 10,
    newTopicTests: [
      { topic: "cars", postCount: 3, medianViews: 700, succeeded: false },
      { topic: "overrated_cars", postCount: 2, medianViews: 2_500_000, succeeded: true },
    ],
  });
  expect(recovered.state).toBe("recovered_topic_refresh");
  expect(recovered.canChangeShape).toBe(false);

  const changeShape = evaluateStallDiagnosis({
    ...BASE_STALL_DECAY,
    daysSinceStallDetected: 14,
    newTopicTests: [
      { topic: "t1", postCount: 3, medianViews: 500, succeeded: false },
      { topic: "t2", postCount: 3, medianViews: 400, succeeded: false },
      { topic: "t3", postCount: 3, medianViews: 300, succeeded: false },
    ],
  });
  expect(changeShape.state).toBe("change_shape");
  expect(changeShape.canChangeShape).toBe(true);
});

test("Ch 13: Controlled Stall Diagnosis tracks trailing consecutive topic failures", () => {
  const afterResetSingleFail = evaluateStallDiagnosis({
    ...BASE_STALL_DECAY,
    daysSinceStallDetected: 12,
    newTopicTests: [
      { topic: "t1", postCount: 3, medianViews: 500, succeeded: false },
      { topic: "t2", postCount: 3, medianViews: 1_500_000, succeeded: true },
      { topic: "t3", postCount: 3, medianViews: 400, succeeded: false },
    ],
  });
  expect(afterResetSingleFail.state).toBe("lock_shape_test_topics");
  expect(afterResetSingleFail.failedTopicTestsCount).toBe(1);
  expect(afterResetSingleFail.remainingTopicTests).toBe(2);
  expect(afterResetSingleFail.canChangeShape).toBe(false);

  const afterResetTwoFails = evaluateStallDiagnosis({
    ...BASE_STALL_DECAY,
    daysSinceStallDetected: 13,
    newTopicTests: [
      { topic: "t1", postCount: 3, medianViews: 500, succeeded: false },
      { topic: "t2", postCount: 3, medianViews: 1_500_000, succeeded: true },
      { topic: "t3", postCount: 3, medianViews: 400, succeeded: false },
      { topic: "t4", postCount: 3, medianViews: 350, succeeded: false },
    ],
  });
  expect(afterResetTwoFails.state).toBe("lock_shape_test_topics");
  expect(afterResetTwoFails.failedTopicTestsCount).toBe(2);
  expect(afterResetTwoFails.remainingTopicTests).toBe(1);
  expect(afterResetTwoFails.canChangeShape).toBe(false);

  const succeedThenThreeFails = evaluateStallDiagnosis({
    ...BASE_STALL_DECAY,
    daysSinceStallDetected: 14,
    newTopicTests: [
      { topic: "t0", postCount: 3, medianViews: 2_000_000, succeeded: true },
      { topic: "t1", postCount: 3, medianViews: 500, succeeded: false },
      { topic: "t2", postCount: 3, medianViews: 400, succeeded: false },
      { topic: "t3", postCount: 3, medianViews: 300, succeeded: false },
    ],
  });
  expect(succeedThenThreeFails.state).toBe("change_shape");
  expect(succeedThenThreeFails.failedTopicTestsCount).toBe(3);
  expect(succeedThenThreeFails.remainingTopicTests).toBe(0);
  expect(succeedThenThreeFails.canChangeShape).toBe(true);
});
