import {
  POST_KINDS,
  POST_SHAPES,
  classifyStrangerPost,
  evaluatePublishGate,
  evaluateSelfCompetitionSpacing,
  extractNumericClaims,
  lintFailureMuseum,
  splitExternalLinks,
  validateSendability,
} from "@x-guru/core";
import { buildOfflinePublishPack, createHumanPublishConfirmationToken } from "@x-guru/core/xapi";
import type { Command } from "commander";
import {
  type CliContext,
  parseEnumValue,
  parseOptionalNumber,
  readFileOrInlineText,
} from "../context.js";

function parseOptionalSeriesPart(raw: string | undefined): number | null {
  const parsed = parseOptionalNumber(raw, "series-part");
  if (parsed === undefined) {
    return null;
  }
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new Error(`series-part must be a positive integer (received "${String(parsed)}").`);
  }
  return parsed;
}

interface PostCreateCliOpts {
  body: string;
  kind: string;
  shape?: string;
  topicId?: string;
  parentPostId?: string;
  seriesName?: string;
  seriesPart?: string;
  sendWho?: string;
  sendWhy?: string;
  firstComment?: string;
  omission?: string;
}

function executePostCreate(ctx: CliContext, cmd: Command, opts: PostCreateCliOpts): void {
  const kind = parseEnumValue(opts.kind, POST_KINDS, "post kind") ?? "original";
  const shape =
    opts.shape === undefined
      ? null
      : (parseEnumValue(opts.shape, POST_SHAPES, "post shape") ?? null);
  const seriesPart = parseOptionalSeriesPart(opts.seriesPart);
  const post = ctx.withDb(cmd, (db) =>
    db.repos.posts.createScratchPost({
      kind,
      shape,
      topicPillarId: opts.topicId ?? null,
      parentPostId: opts.parentPostId ?? null,
      seriesName: opts.seriesName ?? null,
      seriesPart,
      body: opts.body,
      sendabilityWho: opts.sendWho ?? null,
      sendabilityWhy: opts.sendWhy ?? null,
      seededFirstComment: opts.firstComment ?? null,
      deliberateOmission: opts.omission ?? null,
    }),
  );
  ctx.emit(cmd, { post }, `Created 24h scratchpad ${post.id}.`);
}

function registerPostCreate(postCmd: Command, ctx: CliContext): void {
  postCmd
    .command("create")
    .description("Create a 24h scratchpad post (never a passive drafts graveyard)")
    .requiredOption("--body <text>", "Human-written post body")
    .option("--kind <kind>", "Post kind", "original")
    .option("--shape <shape>", "Content shape")
    .option("--topic-id <id>", "Topic pillar ID")
    .option("--parent-post-id <id>", "Parent V1 post ID (for V2 / self-quote lineage)")
    .option("--series-name <name>", "Winning-shape series name")
    .option("--series-part <n>", "1-based part number within the series")
    .option("--send-who <who>", "Ch 3 sendability recipient")
    .option("--send-why <why>", "Ch 3 sendability reason")
    .option("--first-comment <text>", "Seeded first comment")
    .option("--omission <text>", "Deliberate omission note for V2")
    .action((opts: PostCreateCliOpts, cmd: Command) => {
      executePostCreate(ctx, cmd, opts);
    });
}

function registerPostCheck(postCmd: Command, ctx: CliContext): void {
  postCmd
    .command("check <postIdOrText>")
    .description("Run Ch 3 & Ch 23 pre-post check")
    .option("--send-who <who>", "Sendability recipient override")
    .option("--send-why <why>", "Sendability reason override")
    .action((postIdOrText: string, opts: { sendWho?: string; sendWhy?: string }, cmd: Command) => {
      const payload = ctx.withDb(cmd, (db) => {
        const post = db.repos.posts.getPost(postIdOrText);
        const text = post?.body ?? readFileOrInlineText(postIdOrText);
        const profile = db.repos.profile.getOrCreateProfile();
        return {
          postId: post?.id ?? null,
          stranger: classifyStrangerPost(text),
          sendability: validateSendability({
            recipient: opts.sendWho ?? post?.sendabilityWho ?? "",
            reason: opts.sendWhy ?? post?.sendabilityWhy ?? "",
          }),
          links: splitExternalLinks(text),
          failureMuseum: lintFailureMuseum({ text, followerCount: profile.followerCount }),
          numericQa: extractNumericClaims(text),
        };
      });
      ctx.emit(cmd, payload, `Post Check: grade=${payload.stranger.grade}`);
    });
}

interface GateCliOpts {
  stranger?: boolean;
  line1?: boolean;
  sendability?: boolean;
  onlyIKnow?: boolean;
  stay2h?: boolean;
  readAloud?: boolean;
}

function executePostGate(ctx: CliContext, cmd: Command, postId: string, opts: GateCliOpts): void {
  const checks = {
    strangerLegible: opts.stranger === true,
    stopForLineOne: opts.line1 === true,
    clearSendability: opts.sendability === true,
    onlyIKnowDetail: opts.onlyIKnow === true,
    stayAndAnswerTwoHours: opts.stay2h === true,
  };
  const readAloudConfirmed = opts.readAloud === true;
  const gateResult = evaluatePublishGate({
    strangerUnderstands: checks.strangerLegible,
    stopForFirstLine: checks.stopForLineOne,
    clearSenderAndRecipient: checks.clearSendability,
    onlyIKnowDetail: checks.onlyIKnowDetail,
    canStayAndAnswer: checks.stayAndAnswerTwoHours,
    readAloudConfirmed,
  });
  const payload = ctx.withDb(cmd, (db) => {
    const post = db.repos.posts.recordFiveChecksGate(postId, checks, readAloudConfirmed);
    const replyText = post.splitLinkReply ?? post.seededFirstComment;
    return {
      post,
      gateResult,
      humanConfirmationToken: post.gatePassed
        ? createHumanPublishConfirmationToken(post.id, post.body, replyText)
        : null,
      offlinePack: post.gatePassed
        ? buildOfflinePublishPack({ mainPost: post.body, replyText })
        : null,
    };
  });
  ctx.emit(cmd, payload, `5-Check Gate (${postId}): ${String(payload.gateResult.score)}/5`);
}

function registerPostGate(postCmd: Command, ctx: CliContext): void {
  postCmd
    .command("gate <postId>")
    .description("Run Ch 23 60-second 5-Check Publish Gate & emit offline Copy + x.com/intent pack")
    .option("--stranger", "Check 1: Cold stranger understands")
    .option("--line1", "Check 2: Would stop scrolling for Line 1")
    .option("--sendability", "Check 3: Clear who sends to whom and why")
    .option("--only-i-know", "Check 4: Concrete detail only I know")
    .option("--stay-2h", "Check 5: Can stay and answer for 2 hours")
    .option("--read-aloud", "Confirmed read-aloud ritual")
    .action((postId: string, opts: GateCliOpts, cmd: Command) => {
      executePostGate(ctx, cmd, postId, opts);
    });
}

function registerScheduleSpread(program: Command, ctx: CliContext): void {
  program
    .command("schedule")
    .description("Opt-in self-competition spacing queue (gated human posts only)")
    .command("spread [postId]")
    .description("Queue a 5-check-passed post or inspect 100%/63%/44%/25% spacing")
    .option("--at <iso>", "ISO timestamp inside your 2-hour reply window")
    .action((postId: string | undefined, opts: { at?: string }, cmd: Command) => {
      const payload = ctx.withDb(cmd, (db) => {
        const queuedPost =
          postId === undefined
            ? null
            : db.repos.posts.queuePostForSpacing(
                postId,
                opts.at ?? new Date(ctx.getNow().getTime() + 2 * 3_600_000).toISOString(),
              );
        const queuedPosts = db.repos.posts.listPosts({ status: "spaced_queue" });
        const timestamps = queuedPosts
          .map((item) => Date.parse(item.scheduledFor ?? item.createdAt))
          .filter((ms) => !Number.isNaN(ms));
        return {
          queuedPost,
          queuedCount: queuedPosts.length,
          spacing: evaluateSelfCompetitionSpacing(timestamps),
        };
      });
      ctx.emit(cmd, payload, `Spaced Queue: ${String(payload.queuedCount)} gated post(s).`);
    });
}

export function registerPostCommands(program: Command, ctx: CliContext): void {
  const postCmd = program
    .command("post")
    .description("24h scratchpads, pre-post checks & 5-Check Publish Gate (strict HITL)");
  registerPostCreate(postCmd, ctx);
  registerPostCheck(postCmd, ctx);
  registerPostGate(postCmd, ctx);
  registerScheduleSpread(program, ctx);
}
