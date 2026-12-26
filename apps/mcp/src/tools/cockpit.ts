import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  THIRTY_DAY_QUESTS,
  auditStrangerPosts,
  evaluateProfileMatch,
  evaluateQuestProgress,
  evaluateSmallAccountAudition,
  lintProfileBio,
} from "@x-guru/core";
import type { XguruDatabaseHandle } from "@x-guru/core/db";
import { z } from "zod";
import { type McpContext, runSafeTool, runSafeToolAsync } from "../context.js";

function buildTodaySnapshot(db: XguruDatabaseHandle, now: Date) {
  const nowIso = now.toISOString();
  const nowMs = now.getTime();
  const today = nowIso.slice(0, 10);
  const profile = db.repos.profile.getOrCreateProfile();
  const completed = db.repos.operations
    .getQuestProgress()
    .filter((r) => r.status === "completed")
    .map((r) => r.dayNumber);
  const questSummary = evaluateQuestProgress(completed);
  const activeAuditions = db.repos.posts.listActiveAuditionPosts(nowIso).map((post) => {
    const publishedAt = post.publishedAt ?? post.createdAt;
    return {
      postId: post.id,
      bodyPreview: post.body.slice(0, 100),
      views: post.views,
      audition: evaluateSmallAccountAudition(
        {
          followerCount: profile.followerCount,
          postKind: post.kind === "quote" || post.kind === "self_quote" ? "quote" : "original",
          publishedAtMs: Date.parse(publishedAt),
          homeFeedViews: post.views,
          likes: post.likes,
        },
        nowMs,
      ),
    };
  });
  return {
    date: today,
    sprint: db.repos.operations.getOrCreateDailySprint(today),
    questSummary,
    currentQuest: questSummary.nextDay ?? THIRTY_DAY_QUESTS[29],
    replyCap: db.repos.engagement.getDailyReplyCount(today),
    activeAuditions,
    selfQuoteDue: db.repos.posts.listSelfQuoteDuePosts(nowIso),
    expiredScratch: db.repos.posts.listExpiredScratchPosts(nowIso),
  };
}

function registerStatusAndToday(server: McpServer, ctx: McpContext): void {
  server.registerTool(
    "xguru_status",
    {
      description:
        "Read X-Guru account status, X API Master Toggle (OFF by default), reply cap, auditions, and active quest.",
      annotations: { readOnlyHint: true },
    },
    () =>
      runSafeTool(() =>
        ctx.withDb((db) => {
          const nowIso = ctx.getNow().toISOString();
          const today = nowIso.slice(0, 10);
          const profile = db.repos.profile.getOrCreateProfile();
          const completed = db.repos.operations
            .getQuestProgress()
            .filter((r) => r.status === "completed")
            .map((r) => r.dayNumber);
          return {
            profile: {
              handle: profile.handle,
              planTier: profile.planTier,
              followerCount: profile.followerCount,
              verifiedFollowerCount: profile.verifiedFollowerCount,
              stage: profile.currentStage,
              xApiEnabled: profile.xApiEnabled,
              offlineAnchor: profile.offlineAnchor,
            },
            topics: db.repos.profile.listTopicPillars({ activeOnly: true }),
            replyCap: db.repos.engagement.getDailyReplyCount(today),
            activeAuditionsCount: db.repos.posts.listActiveAuditionPosts(nowIso).length,
            expiredScratchCount: db.repos.posts.listExpiredScratchPosts(nowIso).length,
            questSummary: evaluateQuestProgress(completed),
            activeExperiment: db.repos.operations.getActiveExperiment() ?? null,
            xApiLedgerToday: db.repos.operations.getDailyXApiUsage(today),
          };
        }),
      ),
  );

  server.registerTool(
    "xguru_today",
    {
      description:
        "Read Today 60-min sprint, active quest, active 2h auditions, and tomorrow's 3 lines.",
      annotations: { readOnlyHint: true },
    },
    () => runSafeTool(() => ctx.withDb((db) => buildTodaySnapshot(db, ctx.getNow()))),
  );
}

function registerAuditSfTool(server: McpServer, ctx: McpContext): void {
  server.registerTool(
    "xguru_audit_sf",
    {
      description:
        "Run Ch 1 Stranger vs Friend (S/F) 2-minute audit on supplied texts or last 10 DB posts.",
      inputSchema: { texts: z.array(z.string()).optional() },
      annotations: { readOnlyHint: true },
    },
    (args) =>
      runSafeTool(() =>
        ctx.withDb((db) => {
          const targets =
            args.texts !== undefined && args.texts.length > 0
              ? args.texts
              : db.repos.posts
                  .listPosts({ status: "published" })
                  .slice(0, 10)
                  .map((p) => p.body);
          return auditStrangerPosts(targets);
        }),
      ),
  );
}

function registerProfileAuditTool(server: McpServer, ctx: McpContext): void {
  server.registerTool(
    "xguru_profile_audit",
    {
      description: "Run Ch 4 2-Second Profile Match Scanner and Ch 17 bio/product funnel audit.",
      inputSchema: {
        bioText: z.string().optional(),
        faceBiggerThanBackground: z.boolean().optional(),
        readerBenefitBio: z.boolean().optional(),
        pinnedFourLines: z.boolean().optional(),
        topFivePostsMatch: z.boolean().optional(),
      },
      annotations: { readOnlyHint: true },
    },
    (args) =>
      runSafeTool(() =>
        ctx.withDb((db) => {
          const profile = db.repos.profile.getOrCreateProfile();
          const pinned = db.repos.vault.getPinnedIntro();
          const bioText = args.bioText ?? profile.bio;
          const conversions = db.repos.operations.listOffPlatformConversions();
          return {
            profileMatch: evaluateProfileMatch({
              faceBiggerThanBackground:
                args.faceBiggerThanBackground ?? profile.avatarPath !== null,
              readerBenefitBio: args.readerBenefitBio ?? bioText.trim().length > 0,
              pinnedFourLines:
                args.pinnedFourLines ?? (pinned !== undefined || profile.pinnedPostId !== null),
              topFivePostsMatch: args.topFivePostsMatch ?? true,
              bioText,
            }),
            bioLint: lintProfileBio(bioText),
            offPlatformConversions: {
              count: conversions.length,
              totalClicks: conversions.reduce((acc, item) => acc + item.clicks, 0),
              totalSignups: conversions.reduce((acc, item) => acc + item.signups, 0),
            },
          };
        }),
      ),
  );
}

function registerSyncPreview(server: McpServer, ctx: McpContext): void {
  server.registerTool(
    "xguru_sync_preview",
    {
      description: "Preview X API call estimate and Master Toggle status with ZERO network calls.",
      inputSchema: {
        operation: z
          .enum([
            "get_profile",
            "get_user_posts",
            "search_moving_trains",
            "get_post_replies",
            "sync_profile_and_posts",
          ])
          .default("sync_profile_and_posts"),
        handle: z.string().optional(),
        query: z.string().optional(),
        conversationId: z.string().optional(),
        maxResults: z.number().int().min(5).max(100).optional(),
      },
      annotations: { readOnlyHint: true },
    },
    (args) =>
      runSafeToolAsync(() =>
        ctx.withDbAsync((db, xapi) => {
          const profile = db.repos.profile.getOrCreateProfile();
          const estimate = xapi.estimateOperation({
            operation: args.operation,
            handle: args.handle ?? (profile.handle || "handle"),
            query: args.query,
            conversationId: args.conversationId,
            maxResults: args.maxResults,
          });
          return Promise.resolve({
            dryRun: true,
            xApiEnabled: profile.xApiEnabled,
            status: xapi.getStatus(),
            estimate,
          });
        }),
      ),
  );
}

export function registerCockpitTools(server: McpServer, ctx: McpContext): void {
  registerStatusAndToday(server, ctx);
  registerAuditSfTool(server, ctx);
  registerProfileAuditTool(server, ctx);
  registerSyncPreview(server, ctx);
}
