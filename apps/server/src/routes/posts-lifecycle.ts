import {
  calculateMedian,
  evaluatePublishGate,
  evaluateSelfCompetitionSpacing,
  evaluateV2Breakout,
} from "@x-guru/core";
import { buildOfflinePublishPack, createHumanPublishConfirmationToken } from "@x-guru/core/xapi";
import { type Context, Hono } from "hono";
import type { ServerContext } from "../context.js";
import {
  asNullableString,
  asOptBoolean,
  asOptString,
  asRequiredString,
  handleRouteError,
  readJsonRecord,
} from "../http-utils.js";
import { buildMetricsInput } from "./posts-helpers.js";

function runFiveChecksGate(ctx: ServerContext, postId: string, body: Record<string, unknown>) {
  const checks = {
    strangerLegible: asOptBoolean(body, "strangerLegible") === true,
    stopForLineOne: asOptBoolean(body, "stopForLineOne") === true,
    clearSendability: asOptBoolean(body, "clearSendability") === true,
    onlyIKnowDetail: asOptBoolean(body, "onlyIKnowDetail") === true,
    stayAndAnswerTwoHours: asOptBoolean(body, "stayAndAnswerTwoHours") === true,
  };
  const readAloudConfirmed = asOptBoolean(body, "readAloudConfirmed") === true;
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

function runQueueSpacing(ctx: ServerContext, postId: string, body: Record<string, unknown>) {
  const db = ctx.getDb();
  const post = db.repos.posts.queuePostForSpacing(postId, asRequiredString(body, "scheduledFor"));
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

function buildPublishPayload(postId: string, body: Record<string, unknown>) {
  return {
    postId,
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
    triggeredBy: "manual_ui" as const,
    confirmLocalPublishWhenOffline: asOptBoolean(body, "confirmLocalPublishWhenOffline"),
  };
}

async function handlePublishPost(ctx: ServerContext, c: Context, postId: string) {
  try {
    const result = await ctx
      .getXApi()
      .publishGatedPost(buildPublishPayload(postId, await readJsonRecord(c)));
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
  body: Record<string, unknown>,
) {
  const db = ctx.getDb();
  const post = db.repos.posts.updatePostMetrics(postId, buildMetricsInput(body));
  const published = db.repos.posts.listPosts({ status: "published" });
  const rollingMedian = calculateMedian(published.slice(0, 30).map((p) => p.views));
  const breakout = evaluateV2Breakout(
    {
      id: post.id,
      views: post.views,
      publishedAtMs: Date.parse(post.publishedAt ?? post.createdAt),
    },
    rollingMedian,
    ctx.now().getTime(),
  );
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

export function createPostLifecycleRoutes(ctx: ServerContext) {
  return new Hono()
    .post("/:id/gate", async (c) => {
      try {
        return c.json(runFiveChecksGate(ctx, c.req.param("id"), await readJsonRecord(c)), 200);
      } catch (error) {
        return handleRouteError(c, error);
      }
    })
    .post("/:id/queue", async (c) => {
      try {
        return c.json(runQueueSpacing(ctx, c.req.param("id"), await readJsonRecord(c)), 200);
      } catch (error) {
        return handleRouteError(c, error);
      }
    })
    .post("/:id/publish", (c) => handlePublishPost(ctx, c, c.req.param("id")))
    .patch("/:id/metrics", async (c) => {
      try {
        return c.json(
          updateMetricsAndDetectBreakout(ctx, c.req.param("id"), await readJsonRecord(c)),
          200,
        );
      } catch (error) {
        return handleRouteError(c, error);
      }
    });
}
