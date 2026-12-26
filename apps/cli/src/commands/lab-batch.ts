import {
  CANDIDATE_SHAPES,
  type MatrixPostInput,
  type StallTopicTest,
  analyzeDualEngineFunnel,
  bucketPostsIntoBatches,
  buildTopicShapeMatrix,
  detectWinningShape,
  evaluateStallDiagnosis,
  generateBinomialHitCurve,
} from "@x-guru/core";
import type { XguruDatabaseHandle } from "@x-guru/core/db";
import type { Command } from "commander";
import { type CliContext, parseOptionalNumber } from "../context.js";

function parseTopicTestsJson(raw: string | undefined): StallTopicTest[] {
  if (raw === undefined || raw.trim().length === 0) {
    return [];
  }
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) {
    return [];
  }
  const out: StallTopicTest[] = [];
  for (const entry of parsed as readonly unknown[]) {
    if (typeof entry === "object" && entry !== null) {
      const topicVal: unknown = Reflect.get(entry, "topic");
      const postCountVal: unknown = Reflect.get(entry, "postCount");
      const medianViewsVal: unknown = Reflect.get(entry, "medianViews");
      const succeededVal: unknown = Reflect.get(entry, "succeeded");
      if (typeof topicVal === "string" && topicVal.length > 0) {
        out.push({
          topic: topicVal,
          postCount: typeof postCountVal === "number" ? postCountVal : 1,
          medianViews: typeof medianViewsVal === "number" ? medianViewsVal : 0,
          succeeded: succeededVal === true,
        });
      }
    }
  }
  return out;
}

function buildBatchStatus(db: XguruDatabaseHandle) {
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
  return {
    totalPublished: published.length,
    batches,
    hitCurve: generateBinomialHitCurve(),
    dualEngine,
  };
}

function buildMatrixPayload(db: XguruDatabaseHandle, daysTesting: number) {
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

function registerBatch(program: Command, ctx: CliContext): void {
  const batchCmd = program.command("batch").description("Batch-of-30 containers & outlier retros");
  batchCmd
    .command("status")
    .description("Show Batch-of-30 cohorts, binomial hit curve, and dual-engine funnel")
    .action((_opts, cmd: Command) => {
      const payload = ctx.withDb(cmd, buildBatchStatus);
      ctx.emit(cmd, payload, `Batch-of-30: ${String(payload.totalPublished)} post(s).`);
    });

  batchCmd
    .command("retro")
    .description("Run Batch-30 Outlier Retrospective")
    .option("--batch <n>", "Specific batch number")
    .action((opts: { batch?: string }, cmd: Command) => {
      const requested = parseOptionalNumber(opts.batch, "batch");
      const payload = ctx.withDb(cmd, (db) => {
        const published = db.repos.posts.listPosts({ status: "published" });
        const { batches } = buildBatchStatus(db);
        const batch =
          requested === undefined
            ? (batches.at(-1) ?? null)
            : (batches.find((b) => b.batchNumber === requested) ?? null);
        const topOutliers =
          batch === null
            ? []
            : published
                .filter((p) => (p.batchNumber ?? 1) === batch.batchNumber)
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
        return { batch, topOutliers };
      });
      ctx.emit(cmd, payload, `Batch Retro: outliers=${String(payload.topOutliers.length)}`);
    });
}

function registerMatrix(program: Command, ctx: CliContext): void {
  program
    .command("matrix")
    .description("3x10 Topic-vs-Shape Discovery Matrix")
    .command("status")
    .description("Show 3x10 discovery matrix and Cover-the-Topics >=3/5 winner detector")
    .option("--days <n>", "Days testing shapes", "0")
    .action((opts: { days: string }, cmd: Command) => {
      const days = parseOptionalNumber(opts.days, "days") ?? 0;
      const payload = ctx.withDb(cmd, (db) => buildMatrixPayload(db, days));
      ctx.emit(cmd, payload, `3x10 Matrix: winner=${payload.winner.winningShape ?? "none"}`);
    });
}

function registerStall(program: Command, ctx: CliContext): void {
  program
    .command("diagnose")
    .description("Controlled stall diagnosis")
    .command("stall")
    .description("Run Ch 13 Format vs Topic Fatigue state machine")
    .option("--shape <shape>", "Locked shape", "list")
    .option("--days <n>", "Days since stall detected", "7")
    .option("--prev-impressions <n>", "Previous 2-week impressions", "10000")
    .option("--prev-follows <n>", "Previous 2-week follows", "50")
    .option("--curr-impressions <n>", "Current 2-week impressions", "10000")
    .option("--curr-follows <n>", "Current 2-week follows", "25")
    .option("--views-stalled", "Views stalled")
    .option("--topic-tests <json>", "JSON array of StallTopicTest")
    .action(
      (
        opts: {
          shape: string;
          days: string;
          prevImpressions: string;
          prevFollows: string;
          currImpressions: string;
          currFollows: string;
          viewsStalled?: boolean;
          topicTests?: string;
        },
        cmd: Command,
      ) => {
        const result = evaluateStallDiagnosis({
          lockedShape: opts.shape,
          daysSinceStallDetected: parseOptionalNumber(opts.days, "days") ?? 0,
          previousTwoWeekImpressions:
            parseOptionalNumber(opts.prevImpressions, "prev-impressions") ?? 0,
          previousTwoWeekFollows: parseOptionalNumber(opts.prevFollows, "prev-follows") ?? 0,
          currentTwoWeekImpressions:
            parseOptionalNumber(opts.currImpressions, "curr-impressions") ?? 0,
          currentTwoWeekFollows: parseOptionalNumber(opts.currFollows, "curr-follows") ?? 0,
          newTopicTests: parseTopicTestsJson(opts.topicTests),
          viewsStalled: opts.viewsStalled === true,
        });
        ctx.emit(cmd, result, `Stall Diagnosis [${result.state}]: ${result.nextAction}`);
      },
    );
}

export function registerLabBatchCommands(program: Command, ctx: CliContext): void {
  registerBatch(program, ctx);
  registerMatrix(program, ctx);
  registerStall(program, ctx);
}
