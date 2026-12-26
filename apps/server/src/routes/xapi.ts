import { X_API_TRIGGERS } from "@x-guru/core";
import {
  type XApiOperationKind,
  buildFollowIntentUrl,
  buildPostIntentUrl,
  buildQuoteIntentUrl,
  buildReplyIntentUrl,
  buildSearchIntentUrl,
  importXPostsIntoDb,
  parseXAnalyticsCsv,
  parseXArchiveJson,
} from "@x-guru/core/xapi";
import { Hono } from "hono";
import type { ServerContext } from "../context.js";
import {
  ValidationError,
  asOptBoolean,
  asOptNumber,
  asOptString,
  asRequiredString,
  handleRouteError,
  parseEnum,
  parseRequiredEnum,
  readJsonRecord,
} from "../http-utils.js";

const OPERATIONS: readonly XApiOperationKind[] = [
  "get_profile",
  "get_user_posts",
  "search_moving_trains",
  "get_post_replies",
  "sync_profile_and_posts",
  "publish_post",
];

function buildIntentUrlFromBody(body: Record<string, unknown>): string {
  const kind = asRequiredString(body, "kind");
  if (kind === "post") {
    return buildPostIntentUrl({
      text: asOptString(body, "text") ?? "",
      url: asOptString(body, "url"),
    });
  }
  if (kind === "reply") {
    return buildReplyIntentUrl({
      inReplyTo: asRequiredString(body, "inReplyTo"),
      text: asRequiredString(body, "text"),
    });
  }
  if (kind === "quote") {
    return buildQuoteIntentUrl({
      quotePostUrl: asRequiredString(body, "quotePostUrl"),
      text: asRequiredString(body, "text"),
    });
  }
  if (kind === "follow") {
    return buildFollowIntentUrl(asRequiredString(body, "handle"));
  }
  if (kind === "search") {
    return buildSearchIntentUrl(
      asRequiredString(body, "query"),
      asOptBoolean(body, "live") ?? true,
    );
  }
  throw new ValidationError(`Unsupported intent kind: ${kind}`);
}

function createOfflineImportAndIntentRoutes(ctx: ServerContext) {
  return new Hono()
    .post("/import/csv", async (c) => {
      try {
        const body = await readJsonRecord(c);
        const records = parseXAnalyticsCsv(
          asRequiredString(body, "csvText"),
          ctx.now().toISOString(),
        );
        const result = importXPostsIntoDb(ctx.getDb(), records, {
          includeReplies: asOptBoolean(body, "includeReplies"),
        });
        ctx.emitMutation("posts", "import_csv");
        return c.json(result, 200);
      } catch (error) {
        return handleRouteError(c, error);
      }
    })
    .post("/import/archive", async (c) => {
      try {
        const body = await readJsonRecord(c);
        const records = parseXArchiveJson(
          asRequiredString(body, "rawText"),
          ctx.now().toISOString(),
        );
        const result = importXPostsIntoDb(ctx.getDb(), records, {
          includeReplies: asOptBoolean(body, "includeReplies"),
        });
        ctx.emitMutation("posts", "import_archive");
        return c.json(result, 200);
      } catch (error) {
        return handleRouteError(c, error);
      }
    })
    .post("/intents", async (c) => {
      try {
        return c.json({ url: buildIntentUrlFromBody(await readJsonRecord(c)) }, 200);
      } catch (error) {
        return handleRouteError(c, error);
      }
    });
}

function parseSyncOpts(body: Record<string, unknown>) {
  return {
    maxResults: asOptNumber(body, "maxResults"),
    dryRun: asOptBoolean(body, "dryRun"),
    forceRefresh: asOptBoolean(body, "forceRefresh"),
    triggeredBy:
      parseEnum(asOptString(body, "triggeredBy"), X_API_TRIGGERS, "triggeredBy") ?? "manual_ui",
  };
}

function createManualSyncRoutes(ctx: ServerContext) {
  return new Hono()
    .post("/sync/profile", async (c) => {
      try {
        const body = await readJsonRecord(c);
        const handle =
          asOptString(body, "handle") ?? ctx.getDb().repos.profile.getOrCreateProfile().handle;
        if (handle.trim().length === 0) {
          throw new ValidationError("handle is required for profile sync.");
        }
        const result = await ctx.getXApi().syncProfileAndPosts(handle, parseSyncOpts(body));
        if (result.ok) {
          ctx.emitMutation("posts", "sync_profile");
        }
        return c.json(result, 200);
      } catch (error) {
        return handleRouteError(c, error);
      }
    })
    .post("/sync/moving-trains", async (c) => {
      try {
        const body = await readJsonRecord(c);
        return c.json(
          await ctx
            .getXApi()
            .searchMovingTrains(asRequiredString(body, "query"), parseSyncOpts(body)),
          200,
        );
      } catch (error) {
        return handleRouteError(c, error);
      }
    })
    .post("/sync/replies", async (c) => {
      try {
        const body = await readJsonRecord(c);
        return c.json(
          await ctx
            .getXApi()
            .getPostReplies(asRequiredString(body, "conversationId"), parseSyncOpts(body)),
          200,
        );
      } catch (error) {
        return handleRouteError(c, error);
      }
    });
}

function estimateFromBody(ctx: ServerContext, body: Record<string, unknown>) {
  return ctx.getXApi().estimateOperation({
    operation: parseRequiredEnum(
      asRequiredString(body, "operation"),
      OPERATIONS,
      "X API operation",
    ),
    handle: asOptString(body, "handle"),
    userId: asOptString(body, "userId"),
    query: asOptString(body, "query"),
    conversationId: asOptString(body, "conversationId"),
    maxResults: asOptNumber(body, "maxResults"),
    hasReply: asOptBoolean(body, "hasReply"),
    forceRefresh: asOptBoolean(body, "forceRefresh"),
  });
}

export function createXApiRoutes(ctx: ServerContext) {
  return new Hono()
    .route("/", createOfflineImportAndIntentRoutes(ctx))
    .route("/", createManualSyncRoutes(ctx))
    .get("/status", (c) =>
      c.json(
        {
          ...ctx.getXApi().getStatus(),
          ledger: ctx.getDb().repos.operations.listXApiLedger().slice(0, 50),
        },
        200,
      ),
    )
    .put("/toggle", async (c) => {
      try {
        const enabled = asOptBoolean(await readJsonRecord(c), "enabled");
        if (enabled === undefined) {
          throw new ValidationError("enabled (boolean) is required.");
        }
        const profile = ctx.getXApi().setMasterToggle(enabled);
        ctx.eventBus.publish("xapi.toggle_changed", { xApiEnabled: profile.xApiEnabled });
        ctx.emitMutation("account_profile", "toggle_xapi", profile.id);
        return c.json({ xApiEnabled: profile.xApiEnabled, status: ctx.getXApi().getStatus() }, 200);
      } catch (error) {
        return handleRouteError(c, error);
      }
    })
    .post("/estimate", async (c) => {
      try {
        return c.json(estimateFromBody(ctx, await readJsonRecord(c)), 200);
      } catch (error) {
        return handleRouteError(c, error);
      }
    })
    .delete("/cache", (c) => {
      const mode = c.req.query("mode") ?? "all";
      const removed =
        mode === "expired"
          ? ctx.getXApi().cache.purgeExpired(ctx.now().toISOString())
          : ctx.getXApi().cache.clear();
      return c.json({ removed, mode }, 200);
    });
}
