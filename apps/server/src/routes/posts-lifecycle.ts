import { evaluatePublishGate, evaluateSelfCompetitionSpacing } from "@x-guru/core";
import type { UpdatePostMetricsInput } from "@x-guru/core/db";
import { buildOfflinePublishPack, createHumanPublishConfirmationToken } from "@x-guru/core/xapi";
import { type Context, Hono } from "hono";
import {
  type ServerContext,
  computeRollingMedianViews,
  evaluatePostV2Breakout,
} from "../context.js";
import {
  asNullableString,
  asOptBoolean,
  asOptString,
  asRequiredString,
  handleRouteError,
  jsonValidator,
} from "../http-utils.js";
import { buildMetricsInput } from "./posts-helpers.js";
import { type ResurrectPostRequest, createPostResurrectRoute } from "./posts-resurrect.js";

export type { ResurrectPostRequest };

export interface FiveChecksGateRequest {
  readonly strangerLegible?: boolean;
  readonly stopForLineOne?: boolean;
  readonly clearSendability?: boolean;
  readonly onlyIKnowDetail?: boolean;
  readonly stayAndAnswerTwoHours?: boolean;
  readonly readAloudConfirmed?: boolean;
}

export interface QueueSpacingRequest {
  readonly scheduledFor: string;
}

export interface PublishPostRequest {
  readonly gate_passed?: boolean;
  readonly gatePassed?: boolean;
  readonly read_aloud_confirmed?: boolean;
  readonly readAloudConfirmed?: boolean;
  readonly human_confirmation_token?: string;
  readonly humanConfirmationToken?: string;
  readonly replyText?: string | null;
  readonly confirmLocalPublishWhenOffline?: boolean;
}

export interface ParsedPublishRequest {
  readonly gatePassed: boolean;
  readonly readAloudConfirmed: boolean;
  readonly humanConfirmationToken: string;
  readonly replyText: string | null | undefined;
  readonly confirmLocalPublishWhenOffline: boolean | undefined;
}

function parseGateBody(body: Record<string, unknown>) {
  return {
    checks: {
      strangerLegible: asOptBoolean(body, "strangerLegible") === true,
      stopForLineOne: asOptBoolean(body, "stopForLineOne") === true,
      clearSendability: asOptBoolean(body, "clearSendability") === true,
      onlyIKnowDetail: asOptBoolean(body, "onlyIKnowDetail") === true,
      stayAndAnswerTwoHours: asOptBoolean(body, "stayAndAnswerTwoHours") === true,
    },
    readAloudConfirmed: asOptBoolean(body, "readAloudConfirmed") === true,
  };
}

function parsePublishBody(body: Record<string, unknown>): ParsedPublishRequest {
  return {
    gatePassed: asOptBoolean(body, "gate_passed") ?? asOptBoolean(body, "gatePassed") ?? false,
    readAloudConfirmed:
      asOptBoolean(body, "read_aloud_confirmed") ??
      asOptBoolean(body, "readAloudConfirmed") ??
      false,
    humanConfirmationToken:
      asOptString(body, "human_confirmation_token") ??
      asOptString(body, "humanConfirmationToken") ??
      "",
    replyText: asNullableString(body, "replyText"),
    confirmLocalPublishWhenOffline: asOptBoolean(body, "confirmLocalPublishWhenOffline"),
  };
}

function runFiveChecksGate(
  ctx: ServerContext,
  postId: string,
  parsed: ReturnType<typeof parseGateBody>,
) {
  const { checks, readAloudConfirmed } = parsed;
  const gateResult = evaluatePublishGate({
    strangerUnderstands: checks.strangerLegible,
    stopForFirstLine: checks.stopForLineOne,
    clearSenderAndRecipient: checks.clearSendability,
    onlyIKnowDetail: checks.onlyIKnowDetail,
    canStayAndAnswer: checks.stayAndAnswerTwoHours,
    readAloudConfirmed,
  });
  const post = ctx.getDb().repos.posts.recordFiveChecksGate(postId, checks, readAloudConfirmed);
  const replyText = post.splitLinkReply ?? post.seededFirstComment;
  const humanConfirmationToken = post.gatePassed
    ? createHumanPublishConfirmationToken(post.id, post.body, replyText)
    : null;
  ctx.emitMutation("posts", "gate", post.id);
  return { post, gateResult, humanConfirmationToken };
}

function runQueueSpacing(ctx: ServerContext, postId: string, scheduledFor: string) {
  const db = ctx.getDb();
  const post = db.repos.posts.queuePostForSpacing(postId, scheduledFor);
  const timestamps = db.repos.posts
    .listPosts({ status: "spaced_queue" })
    .map((item) => Date.parse(item.scheduledFor ?? item.createdAt))
    .filter((ms) => !Number.isNaN(ms));
  const spacing = evaluateSelfCompetitionSpacing(timestamps);
  const profile = db.repos.profile.getOrCreateProfile();
  const offlinePack = buildOfflinePublishPack({
    mainPost: post.body,
    replyText: post.splitLinkReply ?? post.seededFirstComment,
  });
  ctx.emitMutation("posts", "queue", post.id);
  return { post, spacing, xApiEnabled: profile.xApiEnabled, offlinePack };
}

async function handlePublishPost(
  ctx: ServerContext,
  c: Context,
  postId: string,
  payload: ParsedPublishRequest,
) {
  try {
    const result = await ctx.getXApi().publishGatedPost({
      postId,
      ...payload,
      triggeredBy: "manual_ui" as const,
    });
    if (!result.ok && result.mode === "gate_rejected") {
      return c.json({ error: result.error, code: "GATE_REJECTED", result }, 403);
    }
    if (!result.ok && result.mode === "budget_exceeded") {
      return c.json({ error: result.error, code: "BUDGET_EXCEEDED", result }, 429);
    }
    if (!result.ok && result.mode === "offline") {
      const updated = ctx.getDb().repos.posts.getPost(postId);
      ctx.emitMutation("posts", "publish_offline", postId);
      ctx.eventBus.publish("audition.update", { postId, status: updated?.status ?? "published" });
      return c.json(
        {
          mode: "offline" as const,
          post: updated ?? null,
          fallback: result.fallback,
          estimate: result.estimate,
        },
        200,
      );
    }
    if (!result.ok) {
      return c.json({ error: result.error, code: result.mode.toUpperCase(), result }, 502);
    }
    ctx.emitMutation("posts", "publish_live", postId);
    ctx.eventBus.publish("audition.update", { postId, xPostId: result.data.xPostId });
    return c.json(
      { mode: "live" as const, ...result.data, ledgerEntries: result.ledgerEntries },
      200,
    );
  } catch (error) {
    return handleRouteError(c, error);
  }
}

function updateMetricsAndDetectBreakout(
  ctx: ServerContext,
  postId: string,
  metrics: UpdatePostMetricsInput,
) {
  const db = ctx.getDb();
  const post = db.repos.posts.updatePostMetrics(postId, metrics);
  const published = db.repos.posts.listPosts({ status: "published" });
  const rollingMedian = computeRollingMedianViews(published);
  const breakout = evaluatePostV2Breakout(post, rollingMedian, ctx.now().getTime());
  ctx.emitMutation("posts", "metrics", post.id);
  if (breakout.triggered) {
    ctx.eventBus.publish("breakout.alert", {
      postId: post.id,
      views: post.views,
      rollingMedianViews: breakout.rollingMedianViews,
      multiplier: breakout.multiplier,
      urgency: breakout.urgency,
    });
  }
  return { post, breakout };
}

export interface MarkPublishedRequest {
  readonly xPostId?: string | null;
  readonly publishedAt?: string;
}

function parseMarkPublishedBody(body: Record<string, unknown>): MarkPublishedRequest {
  return {
    xPostId: asNullableString(body, "xPostId"),
    publishedAt: asOptString(body, "publishedAt"),
  };
}

function markPostPublishedLocally(ctx: ServerContext, postId: string, input: MarkPublishedRequest) {
  const post = ctx.getDb().repos.posts.publishPost(postId, {
    publishedAt: input.publishedAt ?? ctx.now().toISOString(),
    xPostId: input.xPostId,
  });
  ctx.emitMutation("posts", "publish_local", post.id);
  if (post.auditionEndsAt !== null) {
    ctx.eventBus.publish("audition.update", { postId: post.id, status: post.status });
  }
  return { post };
}

function createPostPublishRoutes(ctx: ServerContext) {
  return new Hono()
    .post(
      "/:id/publish",
      jsonValidator<PublishPostRequest, ParsedPublishRequest>(parsePublishBody),
      (c) => handlePublishPost(ctx, c, c.req.param("id"), c.req.valid("json")),
    )
    .post(
      "/:id/mark-published",
      jsonValidator<MarkPublishedRequest>(parseMarkPublishedBody),
      (c) => {
        try {
          return c.json(markPostPublishedLocally(ctx, c.req.param("id"), c.req.valid("json")), 200);
        } catch (error) {
          return handleRouteError(c, error);
        }
      },
    )
    .route("/", createPostResurrectRoute(ctx));
}

export function createPostLifecycleRoutes(ctx: ServerContext) {
  return new Hono()
    .post(
      "/:id/gate",
      jsonValidator<FiveChecksGateRequest, ReturnType<typeof parseGateBody>>(parseGateBody),
      (c) => {
        try {
          return c.json(runFiveChecksGate(ctx, c.req.param("id"), c.req.valid("json")), 200);
        } catch (error) {
          return handleRouteError(c, error);
        }
      },
    )
    .post(
      "/:id/queue",
      jsonValidator<QueueSpacingRequest>((body) => ({
        scheduledFor: asRequiredString(body, "scheduledFor"),
      })),
      (c) => {
        try {
          return c.json(
            runQueueSpacing(ctx, c.req.param("id"), c.req.valid("json").scheduledFor),
            200,
          );
        } catch (error) {
          return handleRouteError(c, error);
        }
      },
    )
    .route("/", createPostPublishRoutes(ctx))
    .patch("/:id/metrics", jsonValidator<UpdatePostMetricsInput>(buildMetricsInput), (c) => {
      try {
        return c.json(
          updateMetricsAndDetectBreakout(ctx, c.req.param("id"), c.req.valid("json")),
          200,
        );
      } catch (error) {
        return handleRouteError(c, error);
      }
    });
}
