import type { XApiTrigger } from "@x-guru/core";
import {
  type EstimateOperationInput,
  type NicheSearchMode,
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
  asQueryString,
  asRequiredString,
  handleRouteError,
  jsonValidator,
  parseEnum,
  queryValidator,
} from "../http-utils.js";
import { NICHE_SEARCH_MODES, parseEstimateBody, parseSyncOpts } from "./xapi-parsers.js";

export interface ImportCsvRequest {
  readonly csvText: string;
  readonly includeReplies?: boolean;
}

export interface ImportArchiveRequest {
  readonly rawText: string;
  readonly includeReplies?: boolean;
}

export interface BuildIntentRequest {
  readonly kind: "post" | "reply" | "quote" | "follow" | "search";
  readonly text?: string;
  readonly url?: string;
  readonly inReplyTo?: string;
  readonly quotePostUrl?: string;
  readonly handle?: string;
  readonly query?: string;
  readonly live?: boolean;
}

export interface SyncBaseRequest {
  readonly maxResults?: number;
  readonly dryRun?: boolean;
  readonly forceRefresh?: boolean;
  readonly triggeredBy?: XApiTrigger;
}

export interface SyncProfileRequest extends SyncBaseRequest {
  readonly handle?: string;
}

export interface SyncMovingTrainsRequest extends SyncBaseRequest {
  readonly query: string;
  readonly mode?: NicheSearchMode;
  readonly minFaves?: number;
}

export interface SyncRepliesRequest extends SyncBaseRequest {
  readonly conversationId: string;
}

export interface ToggleXApiRequest {
  readonly enabled: boolean;
}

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
    .post(
      "/import/csv",
      jsonValidator<ImportCsvRequest>((body) => ({
        csvText: asRequiredString(body, "csvText"),
        includeReplies: asOptBoolean(body, "includeReplies"),
      })),
      (c) => {
        try {
          const input = c.req.valid("json");
          const records = parseXAnalyticsCsv(input.csvText, ctx.now().toISOString());
          const result = importXPostsIntoDb(ctx.getDb(), records, {
            includeReplies: input.includeReplies,
          });
          ctx.emitMutation("posts", "import_csv");
          return c.json(result, 200);
        } catch (error) {
          return handleRouteError(c, error);
        }
      },
    )
    .post(
      "/import/archive",
      jsonValidator<ImportArchiveRequest>((body) => ({
        rawText: asRequiredString(body, "rawText"),
        includeReplies: asOptBoolean(body, "includeReplies"),
      })),
      (c) => {
        try {
          const input = c.req.valid("json");
          const records = parseXArchiveJson(input.rawText, ctx.now().toISOString());
          const result = importXPostsIntoDb(ctx.getDb(), records, {
            includeReplies: input.includeReplies,
          });
          ctx.emitMutation("posts", "import_archive");
          return c.json(result, 200);
        } catch (error) {
          return handleRouteError(c, error);
        }
      },
    )
    .post(
      "/intents",
      jsonValidator<BuildIntentRequest, { readonly url: string }>((body) => ({
        url: buildIntentUrlFromBody(body),
      })),
      (c) => c.json(c.req.valid("json"), 200),
    );
}

async function runProfileSync(ctx: ServerContext, input: SyncProfileRequest) {
  const { handle: rawHandle, ...opts } = input;
  const handle = rawHandle ?? ctx.getDb().repos.profile.getOrCreateProfile().handle;
  if (handle.trim().length === 0) {
    throw new ValidationError("handle is required for profile sync.");
  }
  const result = await ctx.getXApi().syncProfileAndPosts(handle, opts);
  if (result.ok) {
    ctx.emitMutation("posts", "sync_profile");
  }
  return result;
}

function createManualSyncRoutes(ctx: ServerContext) {
  return new Hono()
    .post(
      "/sync/profile",
      jsonValidator<SyncProfileRequest>((b) => ({
        handle: asOptString(b, "handle"),
        ...parseSyncOpts(b),
      })),
      async (c) => {
        try {
          return c.json(await runProfileSync(ctx, c.req.valid("json")), 200);
        } catch (error) {
          return handleRouteError(c, error);
        }
      },
    )
    .post(
      "/sync/moving-trains",
      jsonValidator<SyncMovingTrainsRequest>((b) => ({
        query: asRequiredString(b, "query"),
        mode: parseEnum(asOptString(b, "mode"), NICHE_SEARCH_MODES, "search mode"),
        minFaves: asOptNumber(b, "minFaves"),
        ...parseSyncOpts(b),
      })),
      async (c) => {
        try {
          const { query, ...opts } = c.req.valid("json");
          return c.json(await ctx.getXApi().searchMovingTrains(query, opts), 200);
        } catch (error) {
          return handleRouteError(c, error);
        }
      },
    )
    .post(
      "/sync/replies",
      jsonValidator<SyncRepliesRequest>((b) => ({
        conversationId: asRequiredString(b, "conversationId"),
        ...parseSyncOpts(b),
      })),
      async (c) => {
        try {
          const { conversationId, ...opts } = c.req.valid("json");
          return c.json(await ctx.getXApi().getPostReplies(conversationId, opts), 200);
        } catch (error) {
          return handleRouteError(c, error);
        }
      },
    );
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
    .put(
      "/toggle",
      jsonValidator<ToggleXApiRequest>((body) => {
        const enabled = asOptBoolean(body, "enabled");
        if (enabled === undefined) {
          throw new ValidationError("enabled (boolean) is required.");
        }
        return { enabled };
      }),
      (c) => {
        const profile = ctx.getXApi().setMasterToggle(c.req.valid("json").enabled);
        ctx.eventBus.publish("xapi.toggle_changed", { xApiEnabled: profile.xApiEnabled });
        ctx.emitMutation("account_profile", "toggle_xapi", profile.id);
        return c.json({ xApiEnabled: profile.xApiEnabled, status: ctx.getXApi().getStatus() }, 200);
      },
    )
    .post("/estimate", jsonValidator<EstimateOperationInput>(parseEstimateBody), (c) =>
      c.json(ctx.getXApi().estimateOperation(c.req.valid("json")), 200),
    )
    .delete(
      "/cache",
      queryValidator((q): { readonly mode?: string } => ({ mode: asQueryString(q, "mode") })),
      (c) => {
        const mode = c.req.valid("query").mode ?? "all";
        const removed =
          mode === "expired"
            ? ctx.getXApi().cache.purgeExpired(ctx.now().toISOString())
            : ctx.getXApi().cache.clear();
        return c.json({ removed, mode }, 200);
      },
    );
}
