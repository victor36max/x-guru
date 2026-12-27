import { arr, bool, int, obj, oneOf, opt, str } from "@earendil-works/pi-schema";
import {
  THIRTY_DAY_QUESTS,
  X_UNDER_THE_HOOD_URL,
  auditStrangerPosts,
  deriveStageTier,
  evaluateMutualCircle,
  evaluateProfileMatch,
  evaluateQuestProgress,
  evaluateSmallAccountAudition,
  lintProfileBio,
  selectWeeklyTopBookmarkedPosts,
} from "@x-guru/core";
import type { XguruDatabaseHandle } from "@x-guru/core/db";
import { type ServerContext, resolvePinnedPostText } from "../../context.js";
import { type AgentToolDeps, type XguruAgentTool, defineXguruTool } from "./helpers.js";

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
  const mutualStats = db.repos.engagement.getMutualCircleStats(nowIso);
  const published = db.repos.posts.listPosts({ status: "published" });
  return {
    date: today,
    sprint: db.repos.operations.getOrCreateDailySprint(today),
    questSummary,
    currentQuest: questSummary.nextDay ?? THIRTY_DAY_QUESTS[29],
    replyCap: db.repos.engagement.getDailyReplyCount(today),
    mutualCircle: evaluateMutualCircle({
      mutualCount: mutualStats.mutualCount,
      activeWeeklyMutuals: mutualStats.activeWeeklyMutuals,
      followingCount: profile.followingCount,
    }),
    topBookmarks: selectWeeklyTopBookmarkedPosts(published, nowMs),
    activeAuditions,
    selfQuoteDue: db.repos.posts.listSelfQuoteDuePosts(nowIso),
    expiredScratch: db.repos.posts.listExpiredScratchPosts(nowIso),
  };
}

function makeStatusTool(ctx: ServerContext): XguruAgentTool {
  return defineXguruTool({
    name: "xguru_status",
    label: "Account Status",
    description:
      "Read X-Guru account status, stage tier, last X sync timestamp, X API toggle, reply cap, auditions, and active quest.",
    parameters: obj({}),
    run: () => {
      const db = ctx.getDb();
      const nowIso = ctx.now().toISOString();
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
          stageTier: deriveStageTier(profile.followerCount),
          xApiEnabled: profile.xApiEnabled,
          lastXSyncAt: profile.lastXSyncAt,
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
    },
  });
}

function makeAuditSfTool(ctx: ServerContext): XguruAgentTool {
  return defineXguruTool({
    name: "xguru_audit_sf",
    label: "Stranger vs Friend Audit",
    description:
      "Run Ch 1 Stranger vs Friend (S/F) 2-minute audit on supplied texts or last 10 DB posts.",
    parameters: obj({ texts: opt(arr(str())) }),
    run: (args) => {
      const db = ctx.getDb();
      const targets =
        args.texts !== undefined && args.texts.length > 0
          ? args.texts
          : db.repos.posts
              .listPosts({ status: "published" })
              .slice(0, 10)
              .map((p) => p.body);
      return auditStrangerPosts(targets);
    },
  });
}

function runProfileAuditPayload(
  ctx: ServerContext,
  args: {
    readonly bioText?: string;
    readonly pinnedPostText?: string;
    readonly followingCount?: number;
    readonly mutualCount?: number;
    readonly faceBiggerThanBackground?: boolean;
    readonly readerBenefitBio?: boolean;
    readonly pinnedFourLines?: boolean;
    readonly topFivePostsMatch?: boolean;
  },
) {
  const db = ctx.getDb();
  const profile = db.repos.profile.getOrCreateProfile();
  const pinned = db.repos.vault.getPinnedIntro();
  const bioText = args.bioText ?? profile.bio;
  const mutualStats = db.repos.engagement.getMutualCircleStats(ctx.now().toISOString());
  const conversions = db.repos.operations.listOffPlatformConversions();
  const profileMatch = evaluateProfileMatch({
    faceBiggerThanBackground: args.faceBiggerThanBackground ?? profile.avatarPath !== null,
    readerBenefitBio: args.readerBenefitBio ?? bioText.trim().length > 0,
    pinnedFourLines:
      args.pinnedFourLines ?? (pinned !== undefined || profile.pinnedPostId !== null),
    topFivePostsMatch: args.topFivePostsMatch ?? true,
    bioText,
    pinnedPostText: args.pinnedPostText ?? resolvePinnedPostText(db) ?? undefined,
    followingCount: args.followingCount ?? profile.followingCount,
    mutualCount: args.mutualCount ?? mutualStats.mutualCount,
  });
  return {
    profileMatch,
    bioLint: lintProfileBio(bioText),
    linkScan: profileMatch.linkScan,
    underTheHoodUrl: X_UNDER_THE_HOOD_URL,
    mutualCircle: profileMatch.mutualCircle,
    mutualDensityWarning: profileMatch.mutualDensityWarning,
    offPlatformConversions: {
      count: conversions.length,
      totalClicks: conversions.reduce((acc, item) => acc + item.clicks, 0),
      totalSignups: conversions.reduce((acc, item) => acc + item.signups, 0),
    },
  };
}

function makeProfileAuditTool(ctx: ServerContext): XguruAgentTool {
  return defineXguruTool({
    name: "xguru_profile_audit",
    label: "Profile Match & Bad-Link Audit",
    description:
      "Run Ch 4 2-Second Profile Match Scanner, Bio & Pinned-Post URL/Shortener Scanner (1-week account-label risk), Circle of 50 Mutuals density check, and Ch 17 bio/product funnel audit.",
    parameters: obj({
      bioText: opt(str()),
      pinnedPostText: opt(str()),
      followingCount: opt(int({ minimum: 0 })),
      mutualCount: opt(int({ minimum: 0 })),
      faceBiggerThanBackground: opt(bool()),
      readerBenefitBio: opt(bool()),
      pinnedFourLines: opt(bool()),
      topFivePostsMatch: opt(bool()),
    }),
    run: (args) => runProfileAuditPayload(ctx, args),
  });
}

function makeSyncPreviewTool(ctx: ServerContext): XguruAgentTool {
  return defineXguruTool({
    name: "xguru_sync_preview",
    label: "X API Sync Preview",
    description: "Preview X API call estimate and credit budget status with ZERO network calls.",
    parameters: obj({
      operation: opt(
        oneOf([
          "get_profile",
          "get_user_posts",
          "search_moving_trains",
          "get_post_replies",
          "sync_profile_and_posts",
        ] as const),
      ),
      handle: opt(str()),
      query: opt(str()),
      conversationId: opt(str()),
      maxResults: opt(int({ minimum: 5, maximum: 100 })),
    }),
    run: (args) => {
      const db = ctx.getDb();
      const xapi = ctx.getXApi();
      const profile = db.repos.profile.getOrCreateProfile();
      const estimate = xapi.estimateOperation({
        operation: args.operation ?? "sync_profile_and_posts",
        handle: args.handle ?? (profile.handle || "handle"),
        query: args.query,
        conversationId: args.conversationId,
        maxResults: args.maxResults,
      });
      return { dryRun: true, xApiEnabled: profile.xApiEnabled, status: xapi.getStatus(), estimate };
    },
  });
}

export function createCockpitTools(deps: AgentToolDeps): XguruAgentTool[] {
  const { ctx } = deps;
  const todayTool = defineXguruTool({
    name: "xguru_today",
    label: "Today Cockpit",
    description:
      "Read Today 60-min sprint, active quest, active 2h auditions, and tomorrow's 3 lines.",
    parameters: obj({}),
    run: () => buildTodaySnapshot(ctx.getDb(), ctx.now()),
  });
  return [
    makeStatusTool(ctx),
    todayTool,
    makeAuditSfTool(ctx),
    makeProfileAuditTool(ctx),
    makeSyncPreviewTool(ctx),
  ];
}
