import {
  CANDIDATE_SHAPES,
  type MatrixPostInput,
  REPAIR_TABLE_ROWS,
  type RepairDiagnosticSignals,
  type StallDiagnosisInput,
  type StallTopicTest,
  analyzeDualEngineFunnel,
  bucketPostsIntoBatches,
  buildTopicShapeMatrix,
  detectWinningShape,
  diagnoseRepairRows,
  evaluateStallDiagnosis,
  generateBinomialHitCurve,
  selectWeeklyTopBookmarkedPosts,
} from "@x-guru/core";
import { Hono } from "hono";
import type { ServerContext } from "../context.js";
import {
  asOptBoolean,
  asOptNumber,
  asOptString,
  asQueryString,
  asRequiredString,
  asStringArray,
  isPlainRecord,
  jsonValidator,
  parsePositiveIntQuery,
  queryValidator,
} from "../http-utils.js";

export interface MatrixEvaluateRequest {
  readonly topics?: readonly string[];
  readonly shapes?: readonly string[];
  readonly posts?: readonly MatrixPostInput[];
  readonly daysTesting?: number;
  readonly topN?: number;
  readonly minMatches?: number;
}

function buildBatchesPayload(ctx: ServerContext) {
  const published = ctx.getDb().repos.posts.listPosts({ status: "published" });
  const batches = bucketPostsIntoBatches(
    published.map((p, index) => ({
      id: p.id,
      sequenceNumber: p.sequenceNumber ?? index + 1,
      views: p.views,
      bookmarks: p.bookmarks,
      follows: p.followsAttributed,
    })),
  );
  const dualEngine = analyzeDualEngineFunnel(
    published.map((p) => ({
      id: p.id,
      kind: p.kind === "intro" ? "intro" : p.shape === "list" ? "list" : "other",
      views: p.views,
      followsGained: p.followsAttributed,
    })),
  );
  return {
    totalPublished: published.length,
    batches,
    hitCurve: generateBinomialHitCurve(),
    dualEngine,
    topBookmarks: selectWeeklyTopBookmarkedPosts(published, ctx.now().getTime()),
  };
}

function buildDbMatrixPayload(ctx: ServerContext, daysTesting: number) {
  const db = ctx.getDb();
  const pillars = db.repos.profile.listTopicPillars({ activeOnly: true });
  const pillarMap = new Map(pillars.map((p) => [p.id, p.label]));
  const topics = pillars.map((p) => p.label);
  const published = db.repos.posts.listPosts({ status: "published" });
  const matrixPosts: MatrixPostInput[] = [];
  for (const post of published) {
    const topicLabel = post.topicPillarId === null ? undefined : pillarMap.get(post.topicPillarId);
    if (topicLabel !== undefined && post.shape !== null) {
      matrixPosts.push({ id: post.id, topic: topicLabel, shape: post.shape, views: post.views });
    }
  }
  return {
    topics,
    shapes: CANDIDATE_SHAPES,
    matrix: buildTopicShapeMatrix(topics, matrixPosts),
    winner: detectWinningShape(matrixPosts, { daysTesting }),
  };
}

function parseMatrixPosts(raw: unknown): MatrixPostInput[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const posts: MatrixPostInput[] = [];
  for (const entry of raw as readonly unknown[]) {
    if (!isPlainRecord(entry)) {
      continue;
    }
    const id = asOptString(entry, "id");
    const topic = asOptString(entry, "topic");
    const shape = asOptString(entry, "shape");
    const views = asOptNumber(entry, "views");
    if (id !== undefined && topic !== undefined && shape !== undefined && views !== undefined) {
      posts.push({ id, topic, shape, views });
    }
  }
  return posts;
}

function parseStallTopicTests(raw: unknown): StallTopicTest[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const tests: StallTopicTest[] = [];
  for (const entry of raw as readonly unknown[]) {
    if (!isPlainRecord(entry)) {
      continue;
    }
    const topic = asOptString(entry, "topic");
    if (topic !== undefined) {
      tests.push({
        topic,
        postCount: asOptNumber(entry, "postCount") ?? 0,
        medianViews: asOptNumber(entry, "medianViews") ?? 0,
        succeeded: asOptBoolean(entry, "succeeded") === true,
      });
    }
  }
  return tests;
}

function parseStallDiagnosisBody(body: Record<string, unknown>): StallDiagnosisInput {
  return {
    lockedShape: asRequiredString(body, "lockedShape"),
    daysSinceStallDetected: asOptNumber(body, "daysSinceStallDetected") ?? 0,
    previousTwoWeekImpressions: asOptNumber(body, "previousTwoWeekImpressions") ?? 0,
    previousTwoWeekFollows: asOptNumber(body, "previousTwoWeekFollows") ?? 0,
    currentTwoWeekImpressions: asOptNumber(body, "currentTwoWeekImpressions") ?? 0,
    currentTwoWeekFollows: asOptNumber(body, "currentTwoWeekFollows") ?? 0,
    newTopicTests: parseStallTopicTests(body["newTopicTests"]),
    viewsStalled: asOptBoolean(body, "viewsStalled"),
    directLinkLikesSuspected: asOptBoolean(body, "directLinkLikesSuspected"),
    earlyLikesFollowedByFlatline: asOptBoolean(body, "earlyLikesFollowedByFlatline"),
  };
}

function createRepairAndStallRoutes(ctx: ServerContext) {
  return new Hono()
    .get("/batches", (c) => c.json(buildBatchesPayload(ctx), 200))
    .get("/repair", (c) => c.json({ rows: REPAIR_TABLE_ROWS }, 200))
    .post(
      "/repair/diagnose",
      jsonValidator<RepairDiagnosticSignals>((body) => ({
        medianViews: asOptNumber(body, "medianViews") ?? 0,
        previousMedianViews: asOptNumber(body, "previousMedianViews"),
        followRate: asOptNumber(body, "followRate"),
        bookmarkToViewRate: asOptNumber(body, "bookmarkToViewRate"),
        likesCount: asOptNumber(body, "likesCount"),
        repliesCount: asOptNumber(body, "repliesCount"),
        uniqueRepliersLast10Posts: asOptNumber(body, "uniqueRepliersLast10Posts"),
        hasSingleHitWithoutRepeatFormat: asOptBoolean(body, "hasSingleHitWithoutRepeatFormat"),
        hatesOpeningApp: asOptBoolean(body, "hatesOpeningApp"),
        rapidDirectLinkLikesFlatline: asOptBoolean(body, "rapidDirectLinkLikesFlatline"),
      })),
      (c) => c.json(diagnoseRepairRows(c.req.valid("json")), 200),
    )
    .post("/stall-diagnosis", jsonValidator<StallDiagnosisInput>(parseStallDiagnosisBody), (c) =>
      c.json(evaluateStallDiagnosis(c.req.valid("json")), 200),
    );
}

function createMatrixRoutes(ctx: ServerContext) {
  return new Hono()
    .get(
      "/matrix",
      queryValidator((q): { readonly daysTesting?: number } => ({
        daysTesting: parsePositiveIntQuery(asQueryString(q, "daysTesting"), "daysTesting", 0),
      })),
      (c) => c.json(buildDbMatrixPayload(ctx, c.req.valid("query").daysTesting ?? 0), 200),
    )
    .post(
      "/matrix/evaluate",
      jsonValidator<MatrixEvaluateRequest>((body) => ({
        topics: Array.isArray(body["topics"]) ? asStringArray(body, "topics") : undefined,
        shapes: Array.isArray(body["shapes"]) ? asStringArray(body, "shapes") : undefined,
        posts: Array.isArray(body["posts"]) ? parseMatrixPosts(body["posts"]) : undefined,
        daysTesting: asOptNumber(body, "daysTesting"),
        topN: asOptNumber(body, "topN"),
        minMatches: asOptNumber(body, "minMatches"),
      })),
      (c) => {
        const input = c.req.valid("json");
        const topics = input.topics ?? [];
        const posts = input.posts ?? [];
        return c.json(
          {
            matrix: buildTopicShapeMatrix(topics, posts, input.shapes),
            winner: detectWinningShape(posts, {
              topN: input.topN,
              minMatches: input.minMatches,
              daysTesting: input.daysTesting,
            }),
          },
          200,
        );
      },
    );
}

export function createLabDiagnosticsRoutes(ctx: ServerContext) {
  return new Hono().route("/", createRepairAndStallRoutes(ctx)).route("/", createMatrixRoutes(ctx));
}
