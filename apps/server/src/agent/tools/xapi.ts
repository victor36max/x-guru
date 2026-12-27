import { bool, int, obj, oneOf, opt, str } from "@earendil-works/pi-schema";
import { auditStrangerPosts, deriveStageTier } from "@x-guru/core";
import {
  WINNING_SHAPES_DEFAULT_MIN_FAVES,
  type XApiFailureResult,
  buildNicheSearchQuery,
} from "@x-guru/core/xapi";
import { type ServerContext, computeRollingMedianViews } from "../../context.js";
import {
  type AgentToolDeps,
  type XguruAgentTool,
  defineXguruTool,
  errorToolResult,
} from "./helpers.js";

function mapXApiFailure(failure: XApiFailureResult) {
  return errorToolResult(failure.error, {
    ok: false,
    mode: failure.mode,
    reason: failure.reason ?? null,
    statusCode: failure.statusCode ?? null,
    estimate: failure.estimate ?? null,
    fallback: failure.fallback ?? null,
    ledgerEntries: failure.ledgerEntries ?? [],
  });
}

function resolveHandleOrThrow(explicitHandle: string | undefined, savedHandle: string): string {
  const candidate = (explicitHandle ?? savedHandle).trim().replace(/^@+/u, "");
  if (candidate.length === 0) {
    throw new Error(
      "X handle is required. Pass `handle` or configure your account handle in Settings -> X API Setup.",
    );
  }
  return candidate;
}

function buildStageDiagnosis(ctx: ServerContext) {
  const db = ctx.getDb();
  const updatedProfile = db.repos.profile.getOrCreateProfile();
  const published = db.repos.posts.listPosts({ status: "published" });
  const rollingMedianViews = computeRollingMedianViews(published);
  const sfAudit = auditStrangerPosts(published.slice(0, 10).map((p) => p.body));
  return {
    syncedAt: updatedProfile.lastXSyncAt,
    stageDiagnosis: {
      stage: updatedProfile.currentStage,
      stageTier: deriveStageTier(updatedProfile.followerCount),
      followerCount: updatedProfile.followerCount,
      rollingMedianViews,
      sfAudit: {
        total: sfAudit.total,
        strangerCount: sfAudit.strangerCount,
        friendCount: sfAudit.friendCount,
        strangerRatio: sfAudit.strangerRatio,
      },
    },
  };
}

function makeSyncProfileTool(ctx: ServerContext): XguruAgentTool {
  return defineXguruTool({
    name: "xguru_x_sync_profile",
    label: "Sync Live X Profile & Posts",
    description:
      "Read-only live X API sync: fetches profile (followers, following, verified_type, bio, pinned_tweet_id) and recent posts, persists to SQLite, recomputes stage tier, S/F ratio & rolling median, and returns stage diagnosis.",
    parameters: obj({
      handle: opt(str({ description: "X handle without @ (defaults to saved account handle)." })),
      maxResults: opt(int({ minimum: 5, maximum: 100 })),
      forceRefresh: opt(bool()),
    }),
    run: async (args) => {
      const savedProfile = ctx.getDb().repos.profile.getOrCreateProfile();
      const handle = resolveHandleOrThrow(args.handle, savedProfile.handle);
      const res = await ctx.getXApi().syncProfileAndPosts(handle, {
        maxResults: args.maxResults,
        forceRefresh: args.forceRefresh,
        triggeredBy: "agent",
      });
      if (!res.ok) {
        return mapXApiFailure(res);
      }
      ctx.emitMutation("xapi", "sync_profile", handle);
      const { syncedAt, stageDiagnosis } = buildStageDiagnosis(ctx);
      return {
        ok: true,
        mode: res.mode,
        syncedAt,
        profile: res.data.profile,
        importedPosts: {
          parsedCount: res.data.importedPosts.parsedCount,
          importedCount: res.data.importedPosts.importedCount,
          updatedCount: res.data.importedPosts.updatedCount,
          skippedRepliesCount: res.data.importedPosts.skippedRepliesCount,
        },
        stageDiagnosis,
        ledgerEntries: res.ledgerEntries,
        estimate: res.estimate,
      };
    },
  });
}

function makeGetProfileTool(ctx: ServerContext): XguruAgentTool {
  return defineXguruTool({
    name: "xguru_x_get_profile",
    label: "Inspect Live X Profile",
    description:
      "Read-only live X API lookup: inspects any X account's public bio, follower/following counts, verified tier, and pinned post.",
    parameters: obj({
      handle: opt(str({ description: "X handle to inspect (defaults to saved account handle)." })),
      forceRefresh: opt(bool()),
    }),
    run: async (args) => {
      const savedProfile = ctx.getDb().repos.profile.getOrCreateProfile();
      const handle = resolveHandleOrThrow(args.handle, savedProfile.handle);
      const res = await ctx.getXApi().getProfileByHandle(handle, {
        forceRefresh: args.forceRefresh,
        triggeredBy: "agent",
      });
      if (!res.ok) {
        return mapXApiFailure(res);
      }
      return {
        ok: true,
        mode: res.mode,
        profile: res.data,
        ledgerEntries: res.ledgerEntries,
        estimate: res.estimate,
      };
    },
  });
}

function makeSearchMovingTrainsTool(ctx: ServerContext): XguruAgentTool {
  return defineXguruTool({
    name: "xguru_x_search_moving_trains",
    label: "Search Moving Trains or Winning Shapes",
    description:
      'Read-only live X API search: mode="moving_trains" (default) finds <2h climbing posts for Ch 14 quote posts; mode="winning_shapes" runs `<topic> min_faves:1000` (default minFaves=1000) to find proven niche formats to borrow and remix with your own story.',
    parameters: obj({
      query: str({ minLength: 1, description: "Search query for your topic/niche." }),
      mode: opt(oneOf(["moving_trains", "winning_shapes"] as const)),
      minFaves: opt(int({ minimum: 1, maximum: 1_000_000 })),
      maxResults: opt(int({ minimum: 10, maximum: 100 })),
      forceRefresh: opt(bool()),
    }),
    run: async (args) => {
      const mode = args.mode ?? "moving_trains";
      const minFaves =
        args.minFaves ?? (mode === "winning_shapes" ? WINNING_SHAPES_DEFAULT_MIN_FAVES : undefined);
      const built = buildNicheSearchQuery(args.query, { mode, minFaves });
      const res = await ctx.getXApi().searchMovingTrains(args.query, {
        mode,
        minFaves,
        maxResults: args.maxResults,
        forceRefresh: args.forceRefresh,
        triggeredBy: "agent",
      });
      if (!res.ok) {
        return mapXApiFailure(res);
      }
      return {
        ok: true,
        mode: res.mode,
        searchMode: built.mode,
        minFaves: built.minFaves,
        query: args.query,
        builtQuery: built.xQuery,
        count: res.data.length,
        trains: res.data,
        remixGuidance:
          built.mode === "winning_shapes"
            ? "Borrow the format, bring your own story and original media (never repost someone else's image/video file — X deduplicates identical media/quotes to 1 per feed)."
            : undefined,
        ledgerEntries: res.ledgerEntries,
        estimate: res.estimate,
      };
    },
  });
}

function makeGetPostRepliesTool(ctx: ServerContext): XguruAgentTool {
  return defineXguruTool({
    name: "xguru_x_get_post_replies",
    label: "Fetch Live Post Replies",
    description:
      "Read-only live X API lookup: fetches replies to a post/conversation for Ch 11 V2 comment gap/objection mining and Ch 15 Why? Inbox triage.",
    parameters: obj({
      conversationId: str({ minLength: 1, description: "X post / conversation ID." }),
      maxResults: opt(int({ minimum: 10, maximum: 100 })),
      forceRefresh: opt(bool()),
    }),
    run: async (args) => {
      const res = await ctx.getXApi().getPostReplies(args.conversationId, {
        maxResults: args.maxResults,
        forceRefresh: args.forceRefresh,
        triggeredBy: "agent",
      });
      if (!res.ok) {
        return mapXApiFailure(res);
      }
      return {
        ok: true,
        mode: res.mode,
        conversationId: args.conversationId,
        count: res.data.length,
        replies: res.data,
        ledgerEntries: res.ledgerEntries,
        estimate: res.estimate,
      };
    },
  });
}

export function createXApiAgentTools(deps: AgentToolDeps): XguruAgentTool[] {
  const { ctx } = deps;
  return [
    makeSyncProfileTool(ctx),
    makeGetProfileTool(ctx),
    makeSearchMovingTrainsTool(ctx),
    makeGetPostRepliesTool(ctx),
  ];
}
