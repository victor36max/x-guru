import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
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
} from "@x-guru/core";
import type { XguruDatabaseHandle } from "@x-guru/core/db";
import { z } from "zod";
import { type McpContext, runSafeTool } from "../context.js";

function computeBatchPayload(db: XguruDatabaseHandle, batchNumber?: number) {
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

function registerBatchAndMatrix(server: McpServer, ctx: McpContext): void {
  server.registerTool(
    "xguru_batch_status",
    {
      description:
        "Get Batch-of-30 containers, binomial curve, Dual Engine funnel, and outlier retro.",
      inputSchema: { batchNumber: z.number().int().positive().optional() },
      annotations: { readOnlyHint: true },
    },
    (args) => runSafeTool(() => ctx.withDb((db) => computeBatchPayload(db, args.batchNumber))),
  );

  server.registerTool(
    "xguru_matrix_status",
    {
      description: "Inspect 3x10 Topic-vs-Shape Discovery Matrix and >=3/5 winner detector.",
      inputSchema: { daysTesting: z.number().int().min(0).optional() },
      annotations: { readOnlyHint: true },
    },
    (args) =>
      runSafeTool(() => ctx.withDb((db) => computeMatrixPayload(db, args.daysTesting ?? 0))),
  );
}

function registerStallTool(server: McpServer): void {
  server.registerTool(
    "xguru_diagnose_stall",
    {
      description: "Run Ch 13 Format vs Topic Fatigue Stall Diagnosis + Follows/1M decay.",
      inputSchema: {
        lockedShape: z.string(),
        daysSinceStallDetected: z.number().min(0),
        previousTwoWeekImpressions: z.number().min(0),
        previousTwoWeekFollows: z.number().min(0),
        currentTwoWeekImpressions: z.number().min(0),
        currentTwoWeekFollows: z.number().min(0),
        viewsStalled: z.boolean().optional(),
        newTopicTests: z
          .array(
            z.object({
              topic: z.string(),
              postCount: z.number().int().min(0),
              medianViews: z.number().min(0),
              succeeded: z.boolean(),
            }),
          )
          .optional(),
      },
      annotations: { readOnlyHint: true },
    },
    (args) =>
      runSafeTool(() =>
        evaluateStallDiagnosis({ ...args, newTopicTests: args.newTopicTests ?? [] }),
      ),
  );
}

function registerRepairTool(server: McpServer, ctx: McpContext): void {
  server.registerTool(
    "xguru_repair_diagnose",
    {
      description: "Diagnose account/post symptoms against Ch 22 8-Row Diagnostic Repair Table.",
      inputSchema: {
        medianViews: z.number().min(0).optional(),
        previousMedianViews: z.number().min(0).optional(),
        followRate: z.number().min(0).optional(),
        bookmarkToViewRate: z.number().min(0).optional(),
        likesCount: z.number().min(0).optional(),
        repliesCount: z.number().min(0).optional(),
        uniqueRepliersLast10Posts: z.number().min(0).optional(),
        hasSingleHitWithoutRepeatFormat: z.boolean().optional(),
        hatesOpeningApp: z.boolean().optional(),
      },
      annotations: { readOnlyHint: true },
    },
    (args) =>
      runSafeTool(() =>
        ctx.withDb((db) => {
          const published = db.repos.posts.listPosts({ status: "published" });
          const defaultMedian = calculateMedian(published.slice(0, 30).map((p) => p.views));
          return diagnoseRepairRows({ ...args, medianViews: args.medianViews ?? defaultMedian });
        }),
      ),
  );
}

export function registerLabBatchTools(server: McpServer, ctx: McpContext): void {
  registerBatchAndMatrix(server, ctx);
  registerStallTool(server);
  registerRepairTool(server, ctx);
}
