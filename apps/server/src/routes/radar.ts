import {
  CRITIC_TRIAGE_BUCKETS,
  REPLY_SCAFFOLD_IDS,
  detectAiSlop,
  evaluateReplyCap,
  lintReply,
  triageCriticComment,
  validateMovingTrainQuote,
} from "@x-guru/core";
import { buildQuoteIntentUrl, buildReplyIntentUrl } from "@x-guru/core/xapi";
import { Hono } from "hono";
import type { ServerContext } from "../context.js";
import {
  asNullableString,
  asOptBoolean,
  asOptNumber,
  asOptString,
  asRequiredString,
  handleRouteError,
  parseNullableEnum,
  readJsonRecord,
} from "../http-utils.js";

function logReplyFromBody(ctx: ServerContext, body: Record<string, unknown>) {
  const targetHandle = asRequiredString(body, "targetHandle");
  const replyBody = asRequiredString(body, "replyBody");
  const targetXPostId = asNullableString(body, "targetXPostId");
  const logged = ctx.getDb().repos.engagement.logReply({
    targetHandle,
    targetXPostId,
    targetPostUrl: asNullableString(body, "targetPostUrl"),
    replyBody,
    scaffoldUsed: parseNullableEnum(
      asNullableString(body, "scaffoldUsed"),
      REPLY_SCAFFOLD_IDS,
      "reply scaffold",
    ),
    isMutual: asOptBoolean(body, "isMutual"),
    isStrangerRoom: asOptBoolean(body, "isStrangerRoom"),
    isMovingTrain: asOptBoolean(body, "isMovingTrain"),
    criticTriageBucket: parseNullableEnum(
      asNullableString(body, "criticTriageBucket"),
      CRITIC_TRIAGE_BUCKETS,
      "critic triage bucket",
    ),
    sourcePostId: asNullableString(body, "sourcePostId"),
    dwellSeconds: asOptNumber(body, "dwellSeconds") ?? null,
    repliedAt: ctx.now().toISOString(),
  });
  ctx.emitMutation("reply_log", "log", logged.reply.id);
  ctx.eventBus.publish("reply_cap.updated", {
    dailyCount: logged.dailyCount,
    capStatus: logged.capStatus,
  });
  const intentUrl =
    typeof targetXPostId === "string" && targetXPostId.length > 0
      ? buildReplyIntentUrl({ inReplyTo: targetXPostId, text: replyBody })
      : null;
  return { ...logged, intentUrl };
}

function createReplyRoutes(ctx: ServerContext) {
  return new Hono()
    .get("/replies/cap", (c) => {
      const date = c.req.query("date") ?? ctx.now().toISOString().slice(0, 10);
      const summary = ctx.getDb().repos.engagement.getDailyReplyCount(date);
      return c.json({ ...summary, evaluation: evaluateReplyCap(summary.count) }, 200);
    })
    .post("/replies/lint", async (c) => {
      try {
        const body = await readJsonRecord(c);
        const text = asRequiredString(body, "text");
        const targetPostId = asOptString(body, "targetXPostId");
        return c.json(
          {
            lint: lintReply(text),
            aiSlop: detectAiSlop(text, { parentPostText: asOptString(body, "parentPostText") }),
            intentUrl:
              targetPostId === undefined
                ? null
                : buildReplyIntentUrl({ inReplyTo: targetPostId, text }),
          },
          200,
        );
      } catch (error) {
        return handleRouteError(c, error);
      }
    })
    .post("/replies/log", async (c) => {
      try {
        return c.json(logReplyFromBody(ctx, await readJsonRecord(c)), 201);
      } catch (error) {
        return handleRouteError(c, error);
      }
    });
}

function createCrmRoutes(ctx: ServerContext) {
  return new Hono()
    .get("/crm", (c) => {
      const db = ctx.getDb();
      return c.json(
        {
          regulars: db.repos.engagement.listRecurringRegulars(),
          dailyTargets: db.repos.engagement.listDailyReplyTargets(),
        },
        200,
      );
    })
    .put("/crm", async (c) => {
      try {
        const body = await readJsonRecord(c);
        const contact = ctx.getDb().repos.engagement.upsertCrmContact({
          handle: asRequiredString(body, "handle"),
          displayName: asNullableString(body, "displayName"),
          isMutual: asOptBoolean(body, "isMutual"),
          isDailyReplyTarget: asOptBoolean(body, "isDailyReplyTarget"),
          topicPillarId: asNullableString(body, "topicPillarId"),
          buildingWhatNotes: asOptString(body, "buildingWhatNotes"),
        });
        ctx.emitMutation("audience_crm", "upsert", contact.id);
        return c.json({ contact }, 200);
      } catch (error) {
        return handleRouteError(c, error);
      }
    })
    .post("/crm/:handle/zero-pitch-dm", (c) => {
      try {
        const contact = ctx
          .getDb()
          .repos.engagement.recordZeroPitchDm(c.req.param("handle"), ctx.now().toISOString());
        ctx.emitMutation("audience_crm", "zero_pitch_dm", contact.id);
        return c.json({ contact }, 200);
      } catch (error) {
        return handleRouteError(c, error);
      }
    });
}

function coachQuoteFromBody(body: Record<string, unknown>) {
  const quoteText = asRequiredString(body, "quoteText");
  const quotePostUrl = asOptString(body, "quotePostUrl");
  const validation = validateMovingTrainQuote({
    sourceAgeMinutes: asOptNumber(body, "sourceAgeMinutes") ?? 30,
    sourceIsClimbing: asOptBoolean(body, "sourceIsClimbing") ?? true,
    topic: asOptString(body, "topic") ?? "building",
    topicHasPulse: asOptBoolean(body, "topicHasPulse"),
    quoteText,
    canStayForFirst20Replies: asOptBoolean(body, "canStayForFirst20Replies") ?? true,
  });
  return {
    validation,
    intentUrl:
      quotePostUrl === undefined ? null : buildQuoteIntentUrl({ quotePostUrl, text: quoteText }),
  };
}

export function createRadarRoutes(ctx: ServerContext) {
  return new Hono()
    .route("/", createReplyRoutes(ctx))
    .route("/", createCrmRoutes(ctx))
    .get("/triage", (c) => {
      try {
        const bucket =
          parseNullableEnum(c.req.query("bucket"), CRITIC_TRIAGE_BUCKETS, "critic triage bucket") ??
          undefined;
        return c.json({ items: ctx.getDb().repos.engagement.listCriticTriage(bucket) }, 200);
      } catch (error) {
        return handleRouteError(c, error);
      }
    })
    .post("/triage/classify", async (c) => {
      try {
        const body = await readJsonRecord(c);
        return c.json(
          triageCriticComment({
            text: asRequiredString(body, "commentText"),
            isAbusiveOverride: asOptBoolean(body, "isAbusiveOverride"),
          }),
          200,
        );
      } catch (error) {
        return handleRouteError(c, error);
      }
    })
    .post("/quote-coach", async (c) => {
      try {
        return c.json(coachQuoteFromBody(await readJsonRecord(c)), 200);
      } catch (error) {
        return handleRouteError(c, error);
      }
    });
}
