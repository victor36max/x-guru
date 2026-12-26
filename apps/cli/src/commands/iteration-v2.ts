import { readFileSync } from "node:fs";
import {
  CONTENT_SHAPES,
  type ContentShapeId,
  POST_SHAPES,
  calculateMedian,
  evaluateV2Breakout,
  generateOneToFivePivots,
  selectResurrectionCandidates,
} from "@x-guru/core";
import { mineV2Comments } from "@x-guru/core/ai";
import type { Command } from "commander";
import {
  type CliContext,
  collectOptionValues,
  parseEnumValue,
  parseOptionalNumber,
} from "../context.js";

const CONTENT_SHAPE_IDS: readonly ContentShapeId[] = CONTENT_SHAPES.map((s) => s.id);

function normalizeContentShape(raw: string | undefined | null): ContentShapeId | undefined {
  if (raw === undefined || raw === null || raw.trim().length === 0) {
    return undefined;
  }
  const mapped = raw === "before_after" ? "before_and_after" : raw;
  return parseEnumValue(mapped, CONTENT_SHAPE_IDS, "content shape");
}

function registerV2Check(v2Cmd: Command, ctx: CliContext): void {
  v2Cmd
    .command("check")
    .description("Check published posts for >=5x median breakout")
    .action((_opts, cmd: Command) => {
      const payload = ctx.withDb(cmd, (db) => {
        const nowMs = ctx.getNow().getTime();
        const published = db.repos.posts.listPosts({ status: "published" });
        const rollingMedian = calculateMedian(published.slice(0, 30).map((p) => p.views));
        const breakouts = published
          .map((p) =>
            evaluateV2Breakout(
              { id: p.id, views: p.views, publishedAtMs: Date.parse(p.publishedAt ?? p.createdAt) },
              rollingMedian,
              nowMs,
            ),
          )
          .filter((ev) => ev.triggered);
        return { rollingMedian, breakouts };
      });
      ctx.emit(cmd, payload, `V2 Breakouts: ${String(payload.breakouts.length)}`);
    });
}

function registerV2Mine(v2Cmd: Command, ctx: CliContext): void {
  v2Cmd
    .command("mine <postIdOrText>")
    .description('Mine "you forgot" & "this is wrong because" comments for V2')
    .option("--comment <text>", "Comment text (repeatable)", collectOptionValues, [])
    .option("--comments-file <path>", "Newline-separated file of comments")
    .option("--persist", "Persist mined clusters to SQLite")
    .action(
      (
        postIdOrText: string,
        opts: { comment: string[]; commentsFile?: string; persist?: boolean },
        cmd: Command,
      ) => {
        const fileComments =
          opts.commentsFile === undefined
            ? []
            : readFileSync(opts.commentsFile, "utf8")
                .split(/\r?\n/u)
                .map((line) => line.trim())
                .filter((line) => line.length > 0);
        const rawComments = [...opts.comment, ...fileComments].map((text) => ({ text }));
        const payload = ctx.withDb(cmd, (db) => {
          const sourcePost = db.repos.posts.getPost(postIdOrText);
          const mined = mineV2Comments(rawComments, sourcePost?.body ?? postIdOrText);
          if (sourcePost !== undefined && opts.persist === true) {
            for (const cluster of mined.clusters) {
              db.repos.posts.createCommentMine({
                sourcePostId: sourcePost.id,
                clusterType: cluster.clusterType,
                clusterLabel: cluster.clusterLabel,
                commentCount: cluster.commentCount,
                sampleComments: [...cluster.sampleComments],
              });
            }
          }
          return { sourcePostId: sourcePost?.id ?? null, mined };
        });
        ctx.emit(cmd, payload, `V2 Mine: ${String(payload.mined.totalComments)} comments.`);
      },
    );
}

function registerMultiplyAndSelfQuote(program: Command, ctx: CliContext): void {
  program
    .command("multiply <postIdOrText>")
    .description("Ch 12 1-to-5 Idea Multiplier generating 5 human-writable briefs")
    .option("--title <title>", "Short title override")
    .option("--person <person>", "Current POV person")
    .option("--shape <shape>", "Current content shape")
    .option("--best-comment <text>", "Best disagreement comment")
    .action(
      (
        postIdOrText: string,
        opts: { title?: string; person?: string; shape?: string; bestComment?: string },
        cmd: Command,
      ) => {
        const pivots = ctx.withDb(cmd, (db) => {
          const post = db.repos.posts.getPost(postIdOrText);
          const coreIdea = post?.body ?? postIdOrText;
          const title = opts.title ?? coreIdea.split("\n")[0]?.trim() ?? "Idea";
          return generateOneToFivePivots({
            title,
            coreIdea,
            currentPerson: opts.person,
            currentShape:
              normalizeContentShape(opts.shape) ??
              normalizeContentShape(post?.shape === "other" ? undefined : post?.shape),
            bestComment: opts.bestComment,
          });
        });
        ctx.emit(cmd, { pivots }, `1-to-5 Multiplier: ${String(pivots.length)} briefs.`);
      },
    );

  program
    .command("self-quote")
    .description("Ch 12 Day +4..+7 Delayed Self-Quote resurfacer")
    .command("due")
    .description("List published posts in Day +4..+7 self-quote window")
    .action((_opts, cmd: Command) => {
      const posts = ctx.withDb(cmd, (db) =>
        db.repos.posts.listSelfQuoteDuePosts(ctx.getNow().toISOString()),
      );
      ctx.emit(cmd, { posts }, `Self-Quote Due: ${String(posts.length)}`);
    });
}

function registerResurrect(program: Command, ctx: CliContext): void {
  program
    .command("queue")
    .description("Second-Chance Resurrection Queue")
    .command("resurrect")
    .description("List 5-check-passed posts <2K views past 48h TTL eligible for retry")
    .action((_opts, cmd: Command) => {
      const payload = ctx.withDb(cmd, (db) =>
        selectResurrectionCandidates(
          db.repos.posts.listPosts({ status: "published" }).map((p) => ({
            id: p.id,
            publishedAtMs: Date.parse(p.publishedAt ?? p.createdAt),
            views: p.views,
            gatePassed: p.gatePassed,
          })),
          ctx.getNow().getTime(),
        ),
      );
      ctx.emit(cmd, payload, `Resurrection Queue: ${String(payload.eligible.length)} eligible.`);
    });
}

function registerSeries(program: Command, ctx: CliContext): void {
  program
    .command("series")
    .description("Ch 10 20-Post Winning-Shape Series")
    .command("start <name>")
    .description("Start a winning-shape series and create Part 1 scratchpad card")
    .option("--shape <shape>", "Winning content shape", "list")
    .option("--topic-id <id>", "Topic pillar ID")
    .option("--count <n>", "Target posts in series", "20")
    .option("--body <text>", "Initial Part 1 body")
    .action(
      (
        name: string,
        opts: { shape: string; topicId?: string; count: string; body?: string },
        cmd: Command,
      ) => {
        const shape = parseEnumValue(opts.shape, POST_SHAPES, "post shape") ?? "list";
        const targetCount = parseOptionalNumber(opts.count, "count") ?? 20;
        const post = ctx.withDb(cmd, (db) =>
          db.repos.posts.createScratchPost({
            kind: "original",
            shape,
            topicPillarId: opts.topicId ?? null,
            seriesName: name,
            seriesPart: 1,
            body: opts.body ?? `${name} — Part 1/${String(targetCount)}`,
          }),
        );
        ctx.emit(
          cmd,
          { seriesName: name, targetCount, shape, part1Post: post },
          `Started series "${name}" -> ${post.id}`,
        );
      },
    );
}

export function registerIterationV2Commands(program: Command, ctx: CliContext): void {
  const v2Cmd = program.command("v2").description("Ch 11 Same-Day V2 Breakout & Comment Miner");
  registerV2Check(v2Cmd, ctx);
  registerV2Mine(v2Cmd, ctx);
  registerMultiplyAndSelfQuote(program, ctx);
  registerResurrect(program, ctx);
  registerSeries(program, ctx);
}
