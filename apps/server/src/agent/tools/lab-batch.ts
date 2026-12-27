import { arr, bool, int, num, obj, opt, str } from "@earendil-works/pi-schema";
import {
  CANDIDATE_SHAPES,
  type MatrixPostInput,
  analyzeDualEngineFunnel,
  bucketPostsIntoBatches,
  buildTopicShapeMatrix,
  calculateMedian,
  detectWinningShape,
  diagnoseRepairRows,
  evaluateStallDiagnosis,
  generateBinomialHitCurve,
  selectWeeklyTopBookmarkedPosts,
} from "@x-guru/core";
import type { XguruDatabaseHandle } from "@x-guru/core/db";
import type { ServerContext } from "../../context.js";
import { type AgentToolDeps, type XguruAgentTool, defineXguruTool } from "./helpers.js";

function computeBatchPayload(db: XguruDatabaseHandle, nowMs: number, batchNumber?: number) {
  const published = db.repos.posts.listPosts({ status: "published" });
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
  const targetBatch =
    batchNumber === undefined
      ? (batches.at(-1) ?? null)
      : (batches.find((b) => b.batchNumber === batchNumber) ?? null);
  const topOutliers =
    targetBatch === null
      ? []
      : published
          .filter((p) => (p.batchNumber ?? 1) === targetBatch.batchNumber)
          .toSorted((a, b) => b.views - a.views)
          .slice(0, 5)
          .map((p) => ({
            id: p.id,
            views: p.views,
            bookmarks: p.bookmarks,
            follows: p.followsAttributed,
            shape: p.shape,
            preview: p.body.slice(0, 80),
          }));
  return {
    totalPublished: published.length,
    batches,
    hitCurve: generateBinomialHitCurve(),
    dualEngine,
    topBookmarks: selectWeeklyTopBookmarkedPosts(published, nowMs),
    retro: { batch: targetBatch, topOutliers },
  };
}

function computeMatrixPayload(db: XguruDatabaseHandle, daysTesting: number) {
  const pillars = db.repos.profile.listTopicPillars({ activeOnly: true });
  const pillarMap = new Map(pillars.map((p) => [p.id, p.label]));
  const topics = pillars.map((p) => p.label);
  const matrixPosts: MatrixPostInput[] = [];
  for (const post of db.repos.posts.listPosts({ status: "published" })) {
    const topic = post.topicPillarId === null ? undefined : pillarMap.get(post.topicPillarId);
    if (topic !== undefined && post.shape !== null) {
      matrixPosts.push({ id: post.id, topic, shape: post.shape, views: post.views });
    }
  }
  return {
    topics,
    shapes: CANDIDATE_SHAPES,
    matrix: buildTopicShapeMatrix(topics, matrixPosts),
    winner: detectWinningShape(matrixPosts, { daysTesting }),
  };
}

function makeStallTool(): XguruAgentTool {
  return defineXguruTool({
    name: "xguru_diagnose_stall",
    label: "Stall Diagnosis",
    description: "Run Ch 13 Format vs Topic Fatigue Stall Diagnosis + Follows/1M decay.",
    parameters: obj({
      lockedShape: str(),
      daysSinceStallDetected: num({ minimum: 0 }),
      previousTwoWeekImpressions: num({ minimum: 0 }),
      previousTwoWeekFollows: num({ minimum: 0 }),
      currentTwoWeekImpressions: num({ minimum: 0 }),
      currentTwoWeekFollows: num({ minimum: 0 }),
      viewsStalled: opt(bool()),
      directLinkLikesSuspected: opt(bool()),
      earlyLikesFollowedByFlatline: opt(bool()),
      newTopicTests: opt(
        arr(
          obj({
            topic: str(),
            postCount: int({ minimum: 0 }),
            medianViews: num({ minimum: 0 }),
            succeeded: bool(),
          }),
        ),
      ),
    }),
    run: (args) => evaluateStallDiagnosis({ ...args, newTopicTests: args.newTopicTests ?? [] }),
  });
}

function makeRepairTool(ctx: ServerContext): XguruAgentTool {
  return defineXguruTool({
    name: "xguru_repair_diagnose",
    label: "8-Row Repair Table",
    description: "Diagnose account/post symptoms against Ch 22 8-Row Diagnostic Repair Table.",
    parameters: obj({
      medianViews: opt(num({ minimum: 0 })),
      previousMedianViews: opt(num({ minimum: 0 })),
      followRate: opt(num({ minimum: 0 })),
      bookmarkToViewRate: opt(num({ minimum: 0 })),
      likesCount: opt(num({ minimum: 0 })),
      repliesCount: opt(num({ minimum: 0 })),
      uniqueRepliersLast10Posts: opt(num({ minimum: 0 })),
      hasSingleHitWithoutRepeatFormat: opt(bool()),
      hatesOpeningApp: opt(bool()),
      rapidDirectLinkLikesFlatline: opt(bool()),
    }),
    run: (args) => {
      const published = ctx.getDb().repos.posts.listPosts({ status: "published" });
      const defaultMedian = calculateMedian(published.slice(0, 30).map((p) => p.views));
      return diagnoseRepairRows({ ...args, medianViews: args.medianViews ?? defaultMedian });
    },
  });
}

export function createLabBatchTools(deps: AgentToolDeps): XguruAgentTool[] {
  const { ctx } = deps;
  const batchStatusTool = defineXguruTool({
    name: "xguru_batch_status",
    label: "Batch-of-30 Status",
    description:
      "Get Batch-of-30 containers, binomial curve, Dual Engine funnel, and outlier retro.",
    parameters: obj({ batchNumber: opt(int({ minimum: 1 })) }),
    run: (args) => computeBatchPayload(ctx.getDb(), ctx.now().getTime(), args.batchNumber),
  });
  const matrixStatusTool = defineXguruTool({
    name: "xguru_matrix_status",
    label: "3x10 Topic-Shape Matrix",
    description: "Inspect 3x10 Topic-vs-Shape Discovery Matrix and >=3/5 winner detector.",
    parameters: obj({ daysTesting: opt(int({ minimum: 0 })) }),
    run: (args) => computeMatrixPayload(ctx.getDb(), args.daysTesting ?? 0),
  });
  return [batchStatusTool, matrixStatusTool, makeStallTool(), makeRepairTool(ctx)];
}
