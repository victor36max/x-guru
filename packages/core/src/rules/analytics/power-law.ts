export const BATCH_SIZE = 30;
export const QUIET_POST_VIEW_THRESHOLD = 5_000;
export const HIT_100K_VIEW_THRESHOLD = 100_000;
export const MEGA_HIT_1M_VIEW_THRESHOLD = 1_000_000;

export const BASELINE_TOTAL_POSTS = 1_722;
export const BASELINE_QUIET_POSTS = 1_232;
export const BASELINE_HITS_100K = 58;
export const BASELINE_HITS_1M = 15;

export const DEFAULT_HIT_RATE_100K = BASELINE_HITS_100K / BASELINE_TOTAL_POSTS;
export const DEFAULT_HIT_RATE_1M = BASELINE_HITS_1M / BASELINE_TOTAL_POSTS;
export const DEFAULT_OUTLIER_MULTIPLIER = 5;

export const DEFAULT_BINOMIAL_CURVE_POINTS = [1, 5, 10, 15, 20, 30, 50, 75, 100] as const;

export interface PowerLawPostInput {
  readonly id: string;
  readonly sequenceNumber: number;
  readonly views: number;
}

export interface PostOutlier {
  readonly id: string;
  readonly sequenceNumber: number;
  readonly views: number;
  readonly baselineMedian: number;
  readonly multiplier: number;
}

export interface BatchOfThirtyCohort {
  readonly batchNumber: number;
  readonly startSequence: number;
  readonly endSequence: number;
  readonly postCount: number;
  readonly isComplete: boolean;
  readonly remainingPosts: number;
  readonly totalViews: number;
  readonly medianViews: number;
  readonly bestPost: PowerLawPostInput | undefined;
  readonly quietCount: number;
  readonly quietRate: number;
  readonly hits100kCount: number;
  readonly hits1mCount: number;
  readonly outliers: readonly PostOutlier[];
}

export interface BinomialCurvePoint {
  readonly postsCount: number;
  readonly probability: number;
}

export interface CalibratedHitRate {
  readonly hitRate: number;
  readonly observedHitRate: number;
  readonly sampleSize: number;
  readonly hitCount: number;
  readonly usedFallback: boolean;
}

export interface OutlierAnalysisResult {
  readonly overallMedian: number;
  readonly totalViews: number;
  readonly topTenViewsShare: number;
  readonly hits100k: readonly PowerLawPostInput[];
  readonly hits1m: readonly PowerLawPostInput[];
  readonly outliers: readonly PostOutlier[];
}

export function getBatchNumber(sequenceNumber: number): number {
  if (!Number.isInteger(sequenceNumber) || sequenceNumber < 1) {
    throw new RangeError("sequenceNumber must be an integer >= 1");
  }
  return Math.floor((sequenceNumber - 1) / BATCH_SIZE) + 1;
}

export function calculateMedian(values: readonly number[]): number {
  if (values.length === 0) {
    return 0;
  }
  const sorted = values.toSorted((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  const upper = sorted[middle];
  if (upper === undefined) {
    return 0;
  }
  if (sorted.length % 2 === 1) {
    return upper;
  }
  const lower = sorted[middle - 1];
  return lower === undefined ? upper : (lower + upper) / 2;
}

export function calculateRollingMedian(
  viewsInOrder: readonly number[],
  windowSize: number = BATCH_SIZE,
): readonly number[] {
  if (!Number.isInteger(windowSize) || windowSize < 1) {
    throw new RangeError("windowSize must be an integer >= 1");
  }
  const result: number[] = [];
  for (let index = 0; index < viewsInOrder.length; index += 1) {
    const start = Math.max(0, index - windowSize + 1);
    result.push(calculateMedian(viewsInOrder.slice(start, index + 1)));
  }
  return result;
}

export function calculateBinomialHitProbability(
  postsCount: number,
  hitProbability: number = DEFAULT_HIT_RATE_100K,
): number {
  if (postsCount <= 0) {
    return 0;
  }
  const clampedP = Math.min(1, Math.max(0, hitProbability));
  return 1 - (1 - clampedP) ** postsCount;
}

export function generateBinomialHitCurve(
  postCounts: readonly number[] = DEFAULT_BINOMIAL_CURVE_POINTS,
  hitProbability: number = DEFAULT_HIT_RATE_100K,
): readonly BinomialCurvePoint[] {
  return postCounts.map((postsCount) => ({
    postsCount,
    probability: calculateBinomialHitProbability(postsCount, hitProbability),
  }));
}

export function calibrateHitRate(
  posts: readonly Pick<PowerLawPostInput, "views">[],
  options: {
    readonly hitThresholdViews?: number;
    readonly minSampleSize?: number;
    readonly fallbackRate?: number;
  } = {},
): CalibratedHitRate {
  const hitThresholdViews = options.hitThresholdViews ?? HIT_100K_VIEW_THRESHOLD;
  const minSampleSize = options.minSampleSize ?? BATCH_SIZE;
  const fallbackRate = options.fallbackRate ?? DEFAULT_HIT_RATE_100K;

  let hitCount = 0;
  for (const post of posts) {
    if (post.views > hitThresholdViews) {
      hitCount += 1;
    }
  }

  const sampleSize = posts.length;
  const observedHitRate = sampleSize > 0 ? hitCount / sampleSize : 0;
  const usedFallback = sampleSize < minSampleSize || hitCount === 0;

  return {
    hitRate: usedFallback ? fallbackRate : observedHitRate,
    observedHitRate,
    sampleSize,
    hitCount,
    usedFallback,
  };
}

function findOutliersForMedian(
  posts: readonly PowerLawPostInput[],
  medianViews: number,
  outlierMultiplier: number,
): readonly PostOutlier[] {
  if (medianViews <= 0) {
    return [];
  }
  const outliers: PostOutlier[] = [];
  for (const post of posts) {
    const multiplier = post.views / medianViews;
    if (multiplier >= outlierMultiplier) {
      outliers.push({
        id: post.id,
        sequenceNumber: post.sequenceNumber,
        views: post.views,
        baselineMedian: medianViews,
        multiplier,
      });
    }
  }
  return outliers.toSorted((left, right) => right.multiplier - left.multiplier);
}

function summarizeBatchCohort(
  batchNumber: number,
  posts: readonly PowerLawPostInput[],
  outlierMultiplier: number,
): BatchOfThirtyCohort {
  const ordered = posts.toSorted((left, right) => left.sequenceNumber - right.sequenceNumber);
  const medianViews = calculateMedian(ordered.map((post) => post.views));

  let totalViews = 0;
  let quietCount = 0;
  let hits100kCount = 0;
  let hits1mCount = 0;
  let bestPost: PowerLawPostInput | undefined;

  for (const post of ordered) {
    totalViews += post.views;
    if (post.views < QUIET_POST_VIEW_THRESHOLD) {
      quietCount += 1;
    }
    if (post.views > HIT_100K_VIEW_THRESHOLD) {
      hits100kCount += 1;
    }
    if (post.views > MEGA_HIT_1M_VIEW_THRESHOLD) {
      hits1mCount += 1;
    }
    if (bestPost === undefined || post.views > bestPost.views) {
      bestPost = post;
    }
  }

  const postCount = ordered.length;
  return {
    batchNumber,
    startSequence: (batchNumber - 1) * BATCH_SIZE + 1,
    endSequence: batchNumber * BATCH_SIZE,
    postCount,
    isComplete: postCount >= BATCH_SIZE,
    remainingPosts: Math.max(0, BATCH_SIZE - postCount),
    totalViews,
    medianViews,
    bestPost,
    quietCount,
    quietRate: postCount > 0 ? quietCount / postCount : 0,
    hits100kCount,
    hits1mCount,
    outliers: findOutliersForMedian(ordered, medianViews, outlierMultiplier),
  };
}

export function bucketPostsIntoBatches(
  posts: readonly PowerLawPostInput[],
  options: { readonly outlierMultiplier?: number } = {},
): readonly BatchOfThirtyCohort[] {
  const outlierMultiplier = options.outlierMultiplier ?? DEFAULT_OUTLIER_MULTIPLIER;
  const grouped = new Map<number, PowerLawPostInput[]>();

  for (const post of posts) {
    const batchNumber = getBatchNumber(post.sequenceNumber);
    const existing = grouped.get(batchNumber);
    if (existing === undefined) {
      grouped.set(batchNumber, [post]);
    } else {
      existing.push(post);
    }
  }

  const batchNumbers = [...grouped.keys()].toSorted((left, right) => left - right);
  return batchNumbers.map((batchNumber) =>
    summarizeBatchCohort(batchNumber, grouped.get(batchNumber) ?? [], outlierMultiplier),
  );
}

export function detectOutliers(
  posts: readonly PowerLawPostInput[],
  options: { readonly outlierMultiplier?: number } = {},
): OutlierAnalysisResult {
  const outlierMultiplier = options.outlierMultiplier ?? DEFAULT_OUTLIER_MULTIPLIER;
  const overallMedian = calculateMedian(posts.map((post) => post.views));

  let totalViews = 0;
  for (const post of posts) {
    totalViews += post.views;
  }

  const sortedByViews = posts.toSorted((left, right) => right.views - left.views);
  let topTenViews = 0;
  for (const post of sortedByViews.slice(0, 10)) {
    topTenViews += post.views;
  }

  const hits100k = sortedByViews.filter((post) => post.views > HIT_100K_VIEW_THRESHOLD);
  const hits1m = sortedByViews.filter((post) => post.views > MEGA_HIT_1M_VIEW_THRESHOLD);

  return {
    overallMedian,
    totalViews,
    topTenViewsShare: totalViews > 0 ? topTenViews / totalViews : 0,
    hits100k,
    hits1m,
    outliers: findOutliersForMedian(sortedByViews, overallMedian, outlierMultiplier),
  };
}
