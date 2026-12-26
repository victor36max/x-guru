import {
  CRITIC_TRIAGE_BUCKETS,
  REPLY_SCAFFOLD_IDS,
  checkOfficialRateCeilings,
  detectAiSlop,
  evaluateReplyCap,
  lintReply,
  triageCriticComment,
  validateMovingTrainQuote,
} from "@x-guru/core";
import { buildQuoteIntentUrl, buildReplyIntentUrl, buildSearchIntentUrl } from "@x-guru/core/xapi";
import type { Command } from "commander";
import { type CliContext, parseEnumValue, parseOptionalNumber } from "../context.js";

interface ReplyLogOpts {
  scaffold?: string;
  mutual?: boolean;
  strangerRoom?: boolean;
  movingTrain?: boolean;
  triage?: string;
  xPostId?: string;
  dwell?: string;
}

interface QuoteCoachOpts {
  age: string;
  notClimbing?: boolean;
  topic: string;
  pulse: boolean;
  cannotStay?: boolean;
  url?: string;
}

function registerCrm(program: Command, ctx: CliContext): void {
  const crmCmd = program.command("crm").description('Audience CRM ("Names, Not Views", Ch 15)');
  crmCmd
    .command("regulars")
    .description("List recurring regulars and weekly zero-pitch DM status")
    .action((_opts, cmd: Command) => {
      const regulars = ctx.withDb(cmd, (db) => db.repos.engagement.listRecurringRegulars());
      ctx.emit(cmd, { regulars }, `Recurring regulars: ${String(regulars.length)}`);
    });

  crmCmd
    .command("log <handle>")
    .description("Upsert an Audience CRM contact or log a weekly zero-pitch DM")
    .option("--name <displayName>", "Display name")
    .option("--mutual", "Mark as mutual follower")
    .option("--daily-target", "Include in Daily 5-Reply Target List")
    .option("--building <notes>", "What they are building")
    .option("--topic-id <id>", "Topic pillar ID")
    .option("--zero-pitch-dm", "Record a weekly zero-pitch DM check-in")
    .action(
      (
        handle: string,
        opts: {
          name?: string;
          mutual?: boolean;
          dailyTarget?: boolean;
          building?: string;
          topicId?: string;
          zeroPitchDm?: boolean;
        },
        cmd: Command,
      ) => {
        const contact = ctx.withDb(cmd, (db) => {
          const upserted = db.repos.engagement.upsertCrmContact({
            handle,
            displayName: opts.name ?? null,
            isMutual: opts.mutual,
            isDailyReplyTarget: opts.dailyTarget,
            buildingWhatNotes: opts.building,
            topicPillarId: opts.topicId ?? null,
          });
          return opts.zeroPitchDm === true
            ? db.repos.engagement.recordZeroPitchDm(upserted.handle, ctx.getNow().toISOString())
            : upserted;
        });
        ctx.emit(cmd, { contact }, `CRM contact @${contact.handle} saved.`);
      },
    );
}

function executeReplyCap(ctx: CliContext, cmd: Command, dateOpt: string | undefined): void {
  const date = dateOpt ?? ctx.getNow().toISOString().slice(0, 10);
  const payload = ctx.withDb(cmd, (db) => {
    const profile = db.repos.profile.getOrCreateProfile();
    const summary = db.repos.engagement.getDailyReplyCount(date);
    const originalPostsToday = db.repos.posts
      .listPosts({ status: "published" })
      .filter((post) => (post.publishedAt ?? post.createdAt).slice(0, 10) === date).length;
    return {
      ...summary,
      originalPostsToday,
      evaluation: evaluateReplyCap(summary.count),
      rateCeilings: checkOfficialRateCeilings({
        isVerified: profile.planTier !== "free",
        originalPostsToday,
        repliesToday: summary.count,
      }),
    };
  });
  ctx.emit(cmd, payload, `Reply Cap (${payload.replyDate}): ${String(payload.count)}/80`);
}

function registerReplyReadAndLint(replyCmd: Command, ctx: CliContext): void {
  replyCmd
    .command("targets")
    .description("List Daily 5-Reply Target accounts")
    .action((_opts, cmd: Command) => {
      const targets = ctx.withDb(cmd, (db) => db.repos.engagement.listDailyReplyTargets());
      ctx.emit(cmd, { targets }, `Daily reply targets: ${String(targets.length)}`);
    });

  replyCmd
    .command("cap")
    .description("Check 80/day anti-shadowban reply cap and official rate ceilings")
    .option("--date <YYYY-MM-DD>", "UTC date")
    .action((opts: { date?: string }, cmd: Command) => {
      executeReplyCap(ctx, cmd, opts.date);
    });

  replyCmd
    .command("lint <text...>")
    .description("Check reply against Receptionist-Reply & AI-slop linters")
    .option("--parent <text>", "Parent post text")
    .option("--x-post-id <id>", "Target X post ID")
    .action((parts: string[], opts: { parent?: string; xPostId?: string }, cmd: Command) => {
      const text = parts.join(" ");
      const payload = {
        lint: lintReply(text),
        aiSlop: detectAiSlop(text, { parentPostText: opts.parent }),
        intentUrl:
          opts.xPostId === undefined
            ? null
            : buildReplyIntentUrl({ inReplyTo: opts.xPostId, text }),
      };
      ctx.emit(cmd, payload, `Reply Lint: passed=${String(payload.lint.passed)}`);
    });
}

function registerReplyLog(replyCmd: Command, ctx: CliContext): void {
  replyCmd
    .command("log <handle> <body...>")
    .description("Log a human-authored reply (<80/day cap; zero auto-reply)")
    .option("--scaffold <id>", "Scaffold used")
    .option("--mutual", "Mutual follower (4x weight)")
    .option("--stranger-room", "Stranger-Room 4-step flow")
    .option("--moving-train", "Reply under moving-train quote")
    .option("--triage <bucket>", "Critic triage bucket")
    .option("--x-post-id <id>", "Target X post ID")
    .option("--dwell <sec>", "Seconds spent reading")
    .action((handle: string, bodyParts: string[], opts: ReplyLogOpts, cmd: Command) => {
      const replyBody = bodyParts.join(" ").trim();
      const result = ctx.withDb(cmd, (db) =>
        db.repos.engagement.logReply({
          targetHandle: handle,
          targetXPostId: opts.xPostId ?? null,
          replyBody,
          scaffoldUsed: parseEnumValue(opts.scaffold, REPLY_SCAFFOLD_IDS, "reply scaffold") ?? null,
          isMutual: opts.mutual === true,
          isStrangerRoom: opts.strangerRoom === true,
          isMovingTrain: opts.movingTrain === true,
          criticTriageBucket:
            parseEnumValue(opts.triage, CRITIC_TRIAGE_BUCKETS, "triage bucket") ?? null,
          dwellSeconds: parseOptionalNumber(opts.dwell, "dwell") ?? null,
          repliedAt: ctx.getNow().toISOString(),
        }),
      );
      const intentUrl =
        opts.xPostId === undefined
          ? null
          : buildReplyIntentUrl({ inReplyTo: opts.xPostId, text: replyBody });
      ctx.emit(cmd, { ...result, intentUrl }, `Logged reply (${String(result.dailyCount)}/80).`);
    });
}

function registerTriage(program: Command, ctx: CliContext): void {
  program
    .command("triage [comment...]")
    .description("Ch 24 3-Bucket Critic Triage")
    .option("--list", "List triaged comments")
    .option("--bucket <bucket>", "Filter bucket")
    .option("--abusive", "Flag comment as abusive")
    .action(
      (
        parts: string[],
        opts: { list?: boolean; bucket?: string; abusive?: boolean },
        cmd: Command,
      ) => {
        const bucket = parseEnumValue(opts.bucket, CRITIC_TRIAGE_BUCKETS, "triage bucket");
        if (opts.list === true || parts.length === 0) {
          const items = ctx.withDb(cmd, (db) => db.repos.engagement.listCriticTriage(bucket));
          ctx.emit(cmd, { items }, `Critic Triage Log: ${String(items.length)} item(s).`);
          return;
        }
        const result = triageCriticComment({
          text: parts.join(" "),
          isAbusiveOverride: opts.abusive === true,
        });
        ctx.emit(cmd, result, `Critic Triage: ${result.bucket}`);
      },
    );
}

function registerQuote(program: Command, ctx: CliContext): void {
  program
    .command("quote")
    .description("Ch 14 Moving-Train Quote Coach")
    .command("coach <text...>")
    .description("Run 6-Point Moving-Train Quote Preflight Coach")
    .option("--age <minutes>", "Source post age in minutes", "30")
    .option("--not-climbing", "Source post not climbing")
    .option("--topic <topic>", "Topic label", "building")
    .option("--no-pulse", "Topic has no active pulse")
    .option("--cannot-stay", "Cannot stay for first 20 replies")
    .option("--url <postUrl>", "Source X post URL")
    .action((parts: string[], opts: QuoteCoachOpts, cmd: Command) => {
      const quoteText = parts.join(" ");
      const validation = validateMovingTrainQuote({
        sourceAgeMinutes: parseOptionalNumber(opts.age, "age") ?? 30,
        sourceIsClimbing: opts.notClimbing !== true,
        topic: opts.topic,
        topicHasPulse: opts.pulse,
        quoteText,
        canStayForFirst20Replies: opts.cannotStay !== true,
      });
      const intentUrl =
        opts.url === undefined
          ? null
          : buildQuoteIntentUrl({ quotePostUrl: opts.url, text: quoteText });
      ctx.emit(cmd, { validation, intentUrl }, `Quote Coach: passed=${String(validation.passed)}`);
    });
}

function registerRadarTrains(program: Command, ctx: CliContext): void {
  program
    .command("radar")
    .description("Ch 14 Moving-Train Radar")
    .command("trains")
    .description("Find <2h moving trains (credit-safe; offline returns search URL)")
    .option("--query <query>", "Search query")
    .option("--dry-run", "Preview exact API call estimate")
    .action(async (opts: { query?: string; dryRun?: boolean }, cmd: Command) => {
      const payload = await ctx.withDbAsync(cmd, async (db, xapi) => {
        const topics = db.repos.profile.listTopicPillars({ activeOnly: true }).map((p) => p.label);
        const query =
          opts.query ?? (topics.length > 0 ? topics.join(" OR ") : "building in public");
        const searchUrl = buildSearchIntentUrl(query, true);
        if (opts.dryRun === true) {
          return {
            dryRun: true,
            query,
            searchUrl,
            estimate: xapi.estimateOperation({ operation: "search_moving_trains", query }),
          };
        }
        return {
          query,
          searchUrl,
          result: await xapi.searchMovingTrains(query, { triggeredBy: "cli" }),
        };
      });
      ctx.emit(cmd, payload, `Moving-Train Radar -> ${payload.searchUrl}`);
    });
}

export function registerRadarCommands(program: Command, ctx: CliContext): void {
  registerCrm(program, ctx);
  const replyCmd = program.command("reply").description("Ch 5 & Ch 15 Reply Engine & 80/day cap");
  registerReplyReadAndLint(replyCmd, ctx);
  registerReplyLog(replyCmd, ctx);
  registerTriage(program, ctx);
  registerQuote(program, ctx);
  registerRadarTrains(program, ctx);
}
