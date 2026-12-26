import {
  THIRTY_DAY_QUESTS,
  calculateMedian,
  evaluateQuestProgress,
  evaluateSmallAccountAudition,
  evaluateV2Breakout,
} from "@x-guru/core";
import type { XguruDatabaseHandle } from "@x-guru/core/db";
import type { Command } from "commander";
import { type CliContext, parseOptionalNumber } from "../context.js";

function computeAuditions(db: XguruDatabaseHandle, nowDate: Date) {
  const nowIso = nowDate.toISOString();
  const nowMs = nowDate.getTime();
  const profile = db.repos.profile.getOrCreateProfile();
  return db.repos.posts.listActiveAuditionPosts(nowIso).map((post) => {
    const publishedAt = post.publishedAt ?? post.createdAt;
    const audition = evaluateSmallAccountAudition(
      {
        followerCount: profile.followerCount,
        postKind: post.kind === "quote" || post.kind === "self_quote" ? "quote" : "original",
        publishedAtMs: Date.parse(publishedAt),
        homeFeedViews: post.views,
        likes: post.likes,
      },
      nowMs,
    );
    return { postId: post.id, bodyPreview: post.body.slice(0, 80), views: post.views, audition };
  });
}

function buildStatusSummary(db: XguruDatabaseHandle, nowDate: Date) {
  const nowIso = nowDate.toISOString();
  const today = nowIso.slice(0, 10);
  const profile = db.repos.profile.getOrCreateProfile();
  const completed = db.repos.operations
    .getQuestProgress()
    .filter((r) => r.status === "completed")
    .map((r) => r.dayNumber);
  const published = db.repos.posts.listPosts({ status: "published" });
  const rollingMedian = calculateMedian(published.slice(0, 30).map((p) => p.views));
  const breakouts = published
    .map((p) =>
      evaluateV2Breakout(
        { id: p.id, views: p.views, publishedAtMs: Date.parse(p.publishedAt ?? p.createdAt) },
        rollingMedian,
        nowDate.getTime(),
      ),
    )
    .filter((ev) => ev.triggered && ev.urgency !== "expired_past_48h");

  return {
    profile: {
      handle: profile.handle,
      planTier: profile.planTier,
      followerCount: profile.followerCount,
      stage: profile.currentStage,
      xApiEnabled: profile.xApiEnabled,
      offlineAnchor: profile.offlineAnchor,
    },
    topics: db.repos.profile
      .listTopicPillars({ activeOnly: true })
      .map((t) => ({ slot: t.slot, label: t.label, category: t.category })),
    replyCap: db.repos.engagement.getDailyReplyCount(today),
    activeAuditionsCount: computeAuditions(db, nowDate).length,
    expiredScratchCount: db.repos.posts.listExpiredScratchPosts(nowIso).length,
    breakoutAlertsCount: breakouts.length,
    questSummary: evaluateQuestProgress(completed),
    activeExperiment: db.repos.operations.getActiveExperiment() ?? null,
    xApiLedgerToday: db.repos.operations.getDailyXApiUsage(today),
  };
}

function buildTodayPayload(db: XguruDatabaseHandle, nowDate: Date) {
  const nowIso = nowDate.toISOString();
  const today = nowIso.slice(0, 10);
  const completed = db.repos.operations
    .getQuestProgress()
    .filter((r) => r.status === "completed")
    .map((r) => r.dayNumber);
  const questSummary = evaluateQuestProgress(completed);
  return {
    date: today,
    sprint: db.repos.operations.getOrCreateDailySprint(today),
    questSummary,
    currentQuestDef: questSummary.nextDay ?? THIRTY_DAY_QUESTS[29],
    replyCap: db.repos.engagement.getDailyReplyCount(today),
    activeAuditions: computeAuditions(db, nowDate),
    selfQuoteDue: db.repos.posts.listSelfQuoteDuePosts(nowIso),
    expiredScratch: db.repos.posts.listExpiredScratchPosts(nowIso),
  };
}

async function runSyncAction(
  ctx: CliContext,
  cmd: Command,
  opts: { dryRun?: boolean; handle?: string; maxResults: string; forceRefresh?: boolean },
): Promise<void> {
  const maxResults = parseOptionalNumber(opts.maxResults, "max-results") ?? 25;
  if (opts.dryRun === true) {
    const dryPayload = await ctx.withDbAsync(cmd, (db, xapi) => {
      const profile = db.repos.profile.getOrCreateProfile();
      const handle = (opts.handle ?? profile.handle).trim();
      const estimate = xapi.estimateOperation({
        operation: "sync_profile_and_posts",
        handle: handle || "handle",
        maxResults,
        forceRefresh: opts.forceRefresh === true,
      });
      return Promise.resolve({
        dryRun: true,
        xApiEnabled: profile.xApiEnabled,
        handle: handle || null,
        estimate,
        status: xapi.getStatus(),
      });
    });
    ctx.emit(
      cmd,
      dryPayload,
      `Sync dry-run: ${String(dryPayload.estimate.estimatedUnits)} unit(s)`,
    );
    return;
  }
  const result = await ctx.withDbAsync(cmd, (db, xapi) => {
    const handle = (opts.handle ?? db.repos.profile.getOrCreateProfile().handle).trim();
    if (handle.length === 0) {
      throw new Error("Provide --handle <handle> or set profile handle first.");
    }
    return xapi.syncProfileAndPosts(handle, {
      maxResults,
      forceRefresh: opts.forceRefresh === true,
      triggeredBy: "cli",
    });
  });
  ctx.emit(cmd, result, `Sync result: ok=${String(result.ok)} mode=${result.mode}`);
}

function registerStatusAndToday(program: Command, ctx: CliContext): void {
  program
    .command("status")
    .description("Show X-Guru cockpit status, X API Master Toggle, reply cap, and active quest")
    .action((_opts, cmd: Command) => {
      const p = ctx.withDb(cmd, (db) => buildStatusSummary(db, ctx.getNow()));
      ctx.emit(cmd, p, `X-Guru Status — Replies: ${String(p.replyCap.count)}/80`);
    });

  program
    .command("today")
    .description("Show Today 60-min 20/20/20 sprint, active quest, auditions, and tomorrow's lines")
    .action((_opts, cmd: Command) => {
      const p = ctx.withDb(cmd, (db) => buildTodayPayload(db, ctx.getNow()));
      ctx.emit(cmd, p, `Today (${p.date}) — Replies: ${String(p.replyCap.count)}/80`);
    });
}

function registerAuditionRunwaySync(program: Command, ctx: CliContext): void {
  program
    .command("audition")
    .description("2-hour small-account audition window")
    .command("status")
    .description("Check active <2h / <=50K / <200-view audition posts")
    .action((_opts, cmd: Command) => {
      const items = ctx.withDb(cmd, (db) => computeAuditions(db, ctx.getNow()));
      ctx.emit(cmd, { activeAuditions: items }, `Active 2h auditions: ${String(items.length)}`);
    });

  program
    .command("runway")
    .description("Show 90-day durable asset floor")
    .action((_opts, cmd: Command) => {
      const p = ctx.withDb(cmd, (db) => {
        const published = db.repos.posts.listPosts({ status: "published" });
        return {
          storyBankCount: db.repos.vault.listStories().length,
          storyBankTarget: 100,
          recurringPeersCount: db.repos.engagement.listRecurringRegulars().length,
          publishedPostsCount: published.length,
          batchesCompleted: Math.floor(published.length / 30),
          introVersionsTested: db.repos.vault.listIntroVersions().length,
          loggedDaysLast90: db.repos.operations.listDailySprints(90).length,
        };
      });
      ctx.emit(cmd, p, `90-Day Runway: stories=${String(p.storyBankCount)}/100`);
    });

  program
    .command("sync")
    .description("Credit-safe manual X API sync (blocked unless Master Toggle is ON)")
    .option("--dry-run", "Preview exact API call estimate with zero network requests")
    .option("--handle <handle>", "X handle to sync")
    .option("--max-results <n>", "Max posts to fetch (5-100)", "25")
    .option("--force-refresh", "Bypass local SQLite response cache")
    .action(
      (
        opts: { dryRun?: boolean; handle?: string; maxResults: string; forceRefresh?: boolean },
        cmd: Command,
      ) => runSyncAction(ctx, cmd, opts),
    );
}

export function registerStatusCommands(program: Command, ctx: CliContext): void {
  registerStatusAndToday(program, ctx);
  registerAuditionRunwaySync(program, ctx);
}
