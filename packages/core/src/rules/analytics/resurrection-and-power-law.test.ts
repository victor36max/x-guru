import { expect, test } from "vitest";
import {
  BATCH_SIZE,
  DAY_MS,
  DEFAULT_HIT_RATE_100K,
  DEFAULT_HIT_RATE_1M,
  HOUR_MS,
  RESURRECTION_MAX_VIEWS,
  RESURRECTION_MIN_AGE_HOURS,
  TEN_LINE_MANIFESTO,
  bucketPostsIntoBatches,
  calculateBinomialHitProbability,
  calculateMedian,
  calculateRollingMedian,
  calibrateHitRate,
  detectOutliers,
  evaluateResurrectionCandidate,
  generateBinomialHitCurve,
  getBatchNumber,
  selectResurrectionCandidates,
  type PowerLawPostInput,
} from "./index.js";

const BASE_MS = Date.UTC(2026, 9, 17, 12, 0, 0);

function buildThirtyFiveBatchPosts(): readonly PowerLawPostInput[] {
  const posts: PowerLawPostInput[] = [];
  for (let seq = 1; seq <= 35; seq += 1) {
    let views = 1_000;
    if (seq === 12) {
      views = 150_000;
    } else if (seq === 28) {
      views = 1_200_000;
    }
    posts.push({ id: `p-${String(seq)}`, sequenceNumber: seq, views });
  }
  return posts;
}

function buildThirtyCalibrationPosts(): readonly { readonly views: number }[] {
  return Array.from({ length: 30 }, (_, index) => ({
    views: index < 3 ? 150_000 : 800,
  }));
}

test("Ch 00 & Ch 25: exposes 10-line manifesto and selects eligible 48h+ <2K posts", () => {
  expect(TEN_LINE_MANIFESTO).toHaveLength(10);
  expect(RESURRECTION_MIN_AGE_HOURS).toBe(48);
  expect(RESURRECTION_MAX_VIEWS).toBe(2_000);

  const nineDaysLater = BASE_MS + 9 * DAY_MS;
  const result = evaluateResurrectionCandidate(
    { id: "intro-1", publishedAtMs: BASE_MS, views: 1_868, gatePassed: true },
    nineDaysLater,
  );
  expect(result.eligible).toBe(true);
  expect(result.reason).toBe("eligible");
  expect(result.retryWindowStatus).toBe("ready_now");
  expect(result.retryWindowStartMs).toBe(BASE_MS + 7 * DAY_MS);
  expect(result.retryWindowEndMs).toBe(BASE_MS + 14 * DAY_MS);
});

test("Ch 00 & Ch 25: handles upcoming, overdue, and all rejection reasons", () => {
  const day3 = BASE_MS + 3 * DAY_MS;
  const day16 = BASE_MS + 16 * DAY_MS;
  const post = { id: "p1", publishedAtMs: BASE_MS, views: 500, gatePassed: true };

  expect(evaluateResurrectionCandidate(post, day3).retryWindowStatus).toBe("upcoming");
  expect(evaluateResurrectionCandidate(post, day16).retryWindowStatus).toBe("overdue");
  expect(evaluateResurrectionCandidate({ ...post, gatePassed: false }, day3).reason).toBe(
    "gate_not_passed",
  );
  expect(evaluateResurrectionCandidate({ ...post, alreadyResurrected: true }, day3).reason).toBe(
    "already_resurrected",
  );
  expect(evaluateResurrectionCandidate(post, BASE_MS + 47 * HOUR_MS).reason).toBe(
    "ttl_not_expired",
  );
  expect(evaluateResurrectionCandidate({ ...post, views: 2_000 }, day3).reason).toBe(
    "views_at_or_above_threshold",
  );
});

test("Ch 00 & Ch 25: partitions and sorts eligible resurrection candidates", () => {
  const now = BASE_MS + 10 * DAY_MS;
  const selection = selectResurrectionCandidates(
    [
      { id: "later", publishedAtMs: BASE_MS + 5 * DAY_MS, views: 900, gatePassed: true },
      { id: "ready", publishedAtMs: BASE_MS, views: 1_200, gatePassed: true },
      { id: "too-big", publishedAtMs: BASE_MS, views: 2_500, gatePassed: true },
    ],
    now,
  );
  expect(selection.eligible.map((item) => item.postId)).toEqual(["ready", "later"]);
  expect(selection.readyNow.map((item) => item.postId)).toEqual(["ready"]);
  expect(selection.ineligible.map((item) => item.postId)).toEqual(["too-big"]);
});

test("Ch 2: maps sequence numbers to floor((seq-1)/30)+1 and validates bounds", () => {
  expect(BATCH_SIZE).toBe(30);
  expect(getBatchNumber(1)).toBe(1);
  expect(getBatchNumber(30)).toBe(1);
  expect(getBatchNumber(31)).toBe(2);
  expect(getBatchNumber(60)).toBe(2);
  expect(getBatchNumber(61)).toBe(3);
  expect(() => getBatchNumber(0)).toThrow(RangeError);
  expect(() => getBatchNumber(1.5)).toThrow(RangeError);
});

test("Ch 2: computes exact medians and rolling medians without mutating inputs", () => {
  const sample = [900, 100, 500, 300];
  expect(calculateMedian([])).toBe(0);
  expect(calculateMedian([42])).toBe(42);
  expect(calculateMedian(sample)).toBe(400);
  expect(sample).toEqual([900, 100, 500, 300]);
  expect(calculateRollingMedian([100, 300, 900, 500], 3)).toEqual([100, 200, 300, 500]);
  expect(() => calculateRollingMedian([100], 0)).toThrow(RangeError);
});

test("Ch 2: matches calibrated Binomial curve (p = 58/1722) and fallback hit calibration", () => {
  expect(DEFAULT_HIT_RATE_100K).toBeCloseTo(58 / 1_722, 10);
  expect(DEFAULT_HIT_RATE_1M).toBeCloseTo(15 / 1_722, 10);
  expect(calculateBinomialHitProbability(0)).toBe(0);
  expect(calculateBinomialHitProbability(10)).toBeCloseTo(0.2901, 3);
  expect(calculateBinomialHitProbability(30)).toBeCloseTo(0.6422, 3);
  expect(calculateBinomialHitProbability(100)).toBeCloseTo(0.9675, 3);

  const curve = generateBinomialHitCurve([10, 30, 100]);
  expect(curve[1]?.probability).toBeCloseTo(0.6422, 3);

  const small = calibrateHitRate([{ views: 200_000 }]);
  expect(small.usedFallback).toBe(true);
  expect(small.hitRate).toBe(DEFAULT_HIT_RATE_100K);

  const observed = calibrateHitRate(buildThirtyCalibrationPosts());
  expect(observed.usedFallback).toBe(false);
  expect(observed.hitRate).toBeCloseTo(0.1, 6);
});

test("Ch 2: groups posts into Batch-of-30 containers and detects >=5x outliers", () => {
  const posts = buildThirtyFiveBatchPosts();
  const batches = bucketPostsIntoBatches(posts);
  expect(batches).toHaveLength(2);
  expect(batches[0]?.isComplete).toBe(true);
  expect(batches[0]?.remainingPosts).toBe(0);
  expect(batches[0]?.hits100kCount).toBe(2);
  expect(batches[0]?.hits1mCount).toBe(1);
  expect(batches[0]?.quietCount).toBe(28);
  expect(batches[0]?.outliers.map((item) => item.id)).toEqual(["p-28", "p-12"]);
  expect(batches[1]?.isComplete).toBe(false);
  expect(batches[1]?.remainingPosts).toBe(25);

  const analysis = detectOutliers(posts);
  expect(analysis.overallMedian).toBe(1_000);
  expect(analysis.outliers).toHaveLength(2);
  expect(analysis.hits100k.map((item) => item.id)).toEqual(["p-28", "p-12"]);
  expect(analysis.hits1m.map((item) => item.id)).toEqual(["p-28"]);
  expect(analysis.topTenViewsShare).toBeGreaterThan(0.9);

  const strictThresholdBatch = bucketPostsIntoBatches([
    { id: "exact-100k", sequenceNumber: 1, views: 100_000 },
    { id: "over-100k", sequenceNumber: 2, views: 100_001 },
    { id: "exact-1m", sequenceNumber: 3, views: 1_000_000 },
    { id: "over-1m", sequenceNumber: 4, views: 1_000_001 },
  ]);
  expect(strictThresholdBatch[0]?.hits100kCount).toBe(3);
  expect(strictThresholdBatch[0]?.hits1mCount).toBe(1);

  const zeroMedianAnalysis = detectOutliers([
    { id: "z1", sequenceNumber: 1, views: 0 },
    { id: "z2", sequenceNumber: 2, views: 0 },
    { id: "hit", sequenceNumber: 3, views: 150_000 },
  ]);
  expect(zeroMedianAnalysis.overallMedian).toBe(0);
  expect(zeroMedianAnalysis.outliers).toEqual([]);
  expect(zeroMedianAnalysis.hits100k.map((item) => item.id)).toEqual(["hit"]);
});
