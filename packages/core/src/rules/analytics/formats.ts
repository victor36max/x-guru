import { calculateMedian } from "./power-law.js";

export type CandidateShapeId =
  | "list"
  | "two_answer_question"
  | "before_after"
  | "photo_one_line"
  | "ranking"
  | "tiny_story_dialogue"
  | "table"
  | "wrong_instruction"
  | "price_breakdown"
  | "letter_to_someone";

export interface CandidateShapeDefinition {
  readonly id: CandidateShapeId;
  readonly label: string;
  readonly promptHint: string;
}

export const CANDIDATE_SHAPES: readonly CandidateShapeDefinition[] = [
  {
    id: "list",
    label: "A list",
    promptHint: "Bookmarkable single long post with concrete weekly actions, numbers, and spice.",
  },
  {
    id: "two_answer_question",
    label: "A question with two answers",
    promptHint: "Force a clean side-picking choice strangers can answer in one line.",
  },
  {
    id: "before_after",
    label: "A before and after",
    promptHint: "Show concrete dated transformation with numbers or visible contrast.",
  },
  {
    id: "photo_one_line",
    label: "A photo with one line",
    promptHint: "Pair one real visual with a sharp single-line observation.",
  },
  {
    id: "ranking",
    label: "A ranking",
    promptHint: "Unfair or debatable ranking of things people in your topic care about.",
  },
  {
    id: "tiny_story_dialogue",
    label: "A tiny story with dialogue",
    promptHint: "One lived scene with real quoted dialogue and a crisp closing lesson.",
  },
  {
    id: "table",
    label: "A table",
    promptHint: "Scannable comparison matrix readers grasp in one second.",
  },
  {
    id: "wrong_instruction",
    label: 'A "wrong instruction"',
    promptHint: "Counterintuitive opener explained immediately in line 2.",
  },
  {
    id: "price_breakdown",
    label: "A price breakdown",
    promptHint: "Real dollar/cost breakdown of a decision, mistake, or lifestyle.",
  },
  {
    id: "letter_to_someone",
    label: "A letter to someone",
    promptHint: "Direct note addressed to a specific person, role, or past self.",
  },
] as const;

export const FIVE_VIRAL_FORMAT_CRITERIA = [
  "You get it in one second (no thinking required before scrolling).",
  "You have to look for yourself in it (self-location).",
  "It is slightly wrong (at least one label or claim provokes correction).",
  "You can send it to one specific person ('This is literally you').",
  "You can make another one tomorrow on a Tuesday when you feel like a potato.",
] as const;

export const COVER_TOPICS_TOP_N = 5;
export const COVER_TOPICS_MIN_MATCHES = 3;
export const FORMAT_DISCOVERY_SPRINT_DAYS = 14;
export const WINNING_SHAPE_SERIES_TARGET = 20;
export const DAY_46_PATIENCE_ANCHOR = 46;

export interface MatrixPostInput {
  readonly id: string;
  readonly topic: string;
  readonly shape: string;
  readonly views: number;
}

export interface TopicShapeCell {
  readonly topic: string;
  readonly shape: string;
  readonly postCount: number;
  readonly totalViews: number;
  readonly medianViews: number;
  readonly bestViews: number;
  readonly tested: boolean;
}

export interface TopicShapeMatrixResult {
  readonly topics: readonly string[];
  readonly shapes: readonly string[];
  readonly cells: readonly TopicShapeCell[];
  readonly testedCellsCount: number;
  readonly totalCellsCount: number;
  readonly coverageRate: number;
  readonly untestedCells: readonly { readonly topic: string; readonly shape: string }[];
}

export type WinnerDetectionStatus =
  | "insufficient_data"
  | "winner_found"
  | "change_topics_keep_testing"
  | "testing_in_progress";

export interface WinningShapeResult {
  readonly status: WinnerDetectionStatus;
  readonly winningShape: string | undefined;
  readonly matchCount: number;
  readonly topPostsCount: number;
  readonly shapeDistribution: Readonly<Record<string, number>>;
  readonly seriesTargetCount: number | undefined;
  readonly recommendation: string;
}

function summarizeCell(
  topic: string,
  shape: string,
  posts: readonly MatrixPostInput[],
): TopicShapeCell {
  const matching = posts.filter((post) => post.topic === topic && post.shape === shape);
  const views = matching.map((post) => post.views);
  let totalViews = 0;
  let bestViews = 0;
  for (const viewCount of views) {
    totalViews += viewCount;
    if (viewCount > bestViews) {
      bestViews = viewCount;
    }
  }
  return {
    topic,
    shape,
    postCount: matching.length,
    totalViews,
    medianViews: calculateMedian(views),
    bestViews,
    tested: matching.length > 0,
  };
}

export function buildTopicShapeMatrix(
  topics: readonly string[],
  posts: readonly MatrixPostInput[],
  shapes: readonly string[] = CANDIDATE_SHAPES.map((shape) => shape.id),
): TopicShapeMatrixResult {
  const cells: TopicShapeCell[] = [];
  const untestedCells: { topic: string; shape: string }[] = [];
  let testedCellsCount = 0;

  for (const topic of topics) {
    for (const shape of shapes) {
      const cell = summarizeCell(topic, shape, posts);
      cells.push(cell);
      if (cell.tested) {
        testedCellsCount += 1;
      } else {
        untestedCells.push({ topic, shape });
      }
    }
  }

  return {
    topics,
    shapes,
    cells,
    testedCellsCount,
    totalCellsCount: cells.length,
    coverageRate: cells.length > 0 ? testedCellsCount / cells.length : 0,
    untestedCells,
  };
}

function findTopShape(distribution: Readonly<Record<string, number>>): {
  readonly shape: string | undefined;
  readonly count: number;
} {
  let bestShape: string | undefined;
  let bestCount = 0;
  for (const [shape, count] of Object.entries(distribution)) {
    if (count > bestCount) {
      bestCount = count;
      bestShape = shape;
    }
  }
  return { shape: bestShape, count: bestCount };
}

function buildNoWinnerResult(params: {
  readonly topPostsCount: number;
  readonly bestCount: number;
  readonly minMatches: number;
  readonly topN: number;
  readonly daysTesting: number;
  readonly distribution: Readonly<Record<string, number>>;
}): WinningShapeResult {
  const status: WinnerDetectionStatus =
    params.daysTesting >= FORMAT_DISCOVERY_SPRINT_DAYS
      ? "change_topics_keep_testing"
      : "testing_in_progress";
  const recommendation =
    status === "change_topics_keep_testing"
      ? `No shape repeated >=${String(params.minMatches)}/${String(params.topN)} after ${String(FORMAT_DISCOVERY_SPRINT_DAYS)} days. Change topics and keep testing (Max's breakthrough chart appeared on Day ${String(DAY_46_PATIENCE_ANCHOR)}).`
      : "Continue testing your 3 topics across the 10 candidate shapes until one shape captures at least 3 of your top 5 posts.";
  return {
    status,
    winningShape: undefined,
    matchCount: params.bestCount,
    topPostsCount: params.topPostsCount,
    shapeDistribution: params.distribution,
    seriesTargetCount: undefined,
    recommendation,
  };
}

export interface DetectWinningShapeOptions {
  readonly topN?: number;
  readonly minMatches?: number;
  readonly daysTesting?: number;
}

export function detectWinningShape(
  posts: readonly MatrixPostInput[],
  options: DetectWinningShapeOptions = {},
): WinningShapeResult {
  const topN = options.topN ?? COVER_TOPICS_TOP_N;
  const minMatches = options.minMatches ?? COVER_TOPICS_MIN_MATCHES;
  const daysTesting = options.daysTesting ?? 0;

  const sortedTop = posts.toSorted((left, right) => right.views - left.views).slice(0, topN);
  const distribution: Record<string, number> = {};
  for (const post of sortedTop) {
    distribution[post.shape] = (distribution[post.shape] ?? 0) + 1;
  }

  if (sortedTop.length < topN) {
    return {
      status: "insufficient_data",
      winningShape: undefined,
      matchCount: 0,
      topPostsCount: sortedTop.length,
      shapeDistribution: distribution,
      seriesTargetCount: undefined,
      recommendation: `Publish at least ${String(topN)} posts across shapes before running the Cover-the-Topics check.`,
    };
  }

  const best = findTopShape(distribution);
  if (best.shape !== undefined && best.count >= minMatches) {
    return {
      status: "winner_found",
      winningShape: best.shape,
      matchCount: best.count,
      topPostsCount: sortedTop.length,
      shapeDistribution: distribution,
      seriesTargetCount: WINNING_SHAPE_SERIES_TARGET,
      recommendation: `Winning shape detected (${String(best.count)}/${String(topN)} top posts are "${best.shape}"). Make ${String(WINNING_SHAPE_SERIES_TARGET)} posts in this shape while varying topics.`,
    };
  }

  return buildNoWinnerResult({
    topPostsCount: sortedTop.length,
    bestCount: best.count,
    minMatches,
    topN,
    daysTesting,
    distribution,
  });
}
