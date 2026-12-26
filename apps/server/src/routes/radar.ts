import {
  CRITIC_TRIAGE_BUCKETS,
  type CriticTriageBucket,
  REPLY_SCAFFOLD_IDS,
  type ReplyScaffoldId,
  checkReplyPace,
  detectAiSlop,
  evaluateReplyCap,
  lintReply,
  triageCriticComment,
  validateMovingTrainQuote,
} from "@x-guru/core";
import type { UpsertCrmContactInput } from "@x-guru/core/db";
import { buildQuoteIntentUrl, buildReplyIntentUrl } from "@x-guru/core/xapi";
import { Hono } from "hono";
import type { ServerContext } from "../context.js";
import {
  asNullableString,
  asOptBoolean,
  asOptNumber,
  asOptString,
  asQueryString,
  asRequiredString,
  handleRouteError,
  jsonValidator,
  parseNullableEnum,
  queryValidator,
} from "../http-utils.js";

export interface LintReplyRequest {
  readonly text: string;
  readonly parentPostText?: string;
  readonly targetXPostId?: string;
}

export interface LogReplyRequest {
  readonly targetHandle: string;
  readonly targetXPostId?: string | null;
  readonly targetPostUrl?: string | null;
  readonly replyBody: string;
  readonly scaffoldUsed?: ReplyScaffoldId | null;
  readonly isMutual?: boolean;
  readonly isStrangerRoom?: boolean;
  readonly isMovingTrain?: boolean;
  readonly criticTriageBucket?: CriticTriageBucket | null;
  readonly sourcePostId?: string | null;
  readonly dwellSeconds?: number | null;
}

export interface TriageClassifyRequest {
  readonly commentText: string;
  readonly isAbusiveOverride?: boolean;
}

export interface QuoteCoachRequest {
  readonly quoteText: string;
  readonly quotePostUrl?: string;
  readonly sourceAgeMinutes?: number;
  readonly sourceIsClimbing?: boolean;
  readonly topic?: string;
  readonly topicHasPulse?: boolean;
  readonly canStayForFirst20Replies?: boolean;
}

function parseLogReplyBody(body: Record<string, unknown>): LogReplyRequest {
  return {
    targetHandle: asRequiredString(body, "targetHandle"),
    targetXPostId: asNullableString(body, "targetXPostId"),
    targetPostUrl: asNullableString(body, "targetPostUrl"),
    replyBody: asRequiredString(body, "replyBody"),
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
  };
}

function logReply(ctx: ServerContext, input: LogReplyRequest) {
  const logged = ctx.getDb().repos.engagement.logReply({
    ...input,
    repliedAt: ctx.now().toISOString(),
  });
  ctx.emitMutation("reply_log", "log", logged.reply.id);
  ctx.eventBus.publish("reply_cap.updated", {
    dailyCount: logged.dailyCount,
    capStatus: logged.capStatus,
  });
  const intentUrl =
    typeof input.targetXPostId === "string" && input.targetXPostId.length > 0
      ? buildReplyIntentUrl({ inReplyTo: input.targetXPostId, text: input.replyBody })
      : null;
  return { ...logged, intentUrl };
}

function getDailyRepliesSummary(ctx: ServerContext, rawDate?: string) {
  const date = rawDate ?? ctx.now().toISOString().slice(0, 10);
  const engagement = ctx.getDb().repos.engagement;
  const summary = engagement.getDailyReplyCount(date);
  const replies = engagement.listRepliesByDate(date);
  const timestampsMs = replies
    .filter(
      (entry) => entry.criticTriageBucket !== "mute" && entry.criticTriageBucket !== "precise",
    )
    .map((entry) => Date.parse(entry.repliedAt))
    .filter((ms) => Number.isFinite(ms));
  return {
    ...summary,
    evaluation: evaluateReplyCap(summary.count),
    pace: checkReplyPace(timestampsMs, ctx.now().getTime()),
    replies,
  };
}

function createReplyRoutes(ctx: ServerContext) {
  return new Hono()
    .get(
      "/replies",
      queryValidator((q): { readonly date?: string } => ({ date: asQueryString(q, "date") })),
      (c) => c.json(getDailyRepliesSummary(ctx, c.req.valid("query").date), 200),
    )
    .get(
      "/replies/cap",
      queryValidator((q): { readonly date?: string } => ({ date: asQueryString(q, "date") })),
      (c) => {
        const date = c.req.valid("query").date ?? ctx.now().toISOString().slice(0, 10);
        const summary = ctx.getDb().repos.engagement.getDailyReplyCount(date);
        return c.json({ ...summary, evaluation: evaluateReplyCap(summary.count) }, 200);
      },
    )
    .post(
      "/replies/lint",
      jsonValidator<LintReplyRequest>((body) => ({
        text: asRequiredString(body, "text"),
        parentPostText: asOptString(body, "parentPostText"),
        targetXPostId: asOptString(body, "targetXPostId"),
      })),
      (c) => {
        const input = c.req.valid("json");
        return c.json(
          {
            lint: lintReply(input.text),
            aiSlop: detectAiSlop(input.text, { parentPostText: input.parentPostText }),
            intentUrl:
              input.targetXPostId === undefined
                ? null
                : buildReplyIntentUrl({ inReplyTo: input.targetXPostId, text: input.text }),
          },
          200,
        );
      },
    )
    .post("/replies/log", jsonValidator<LogReplyRequest>(parseLogReplyBody), (c) => {
      try {
        return c.json(logReply(ctx, c.req.valid("json")), 201);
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
          allContacts: db.repos.engagement.listRecurringRegulars({
            minInteractions: 0,
            limit: 100,
          }),
        },
        200,
      );
    })
    .put(
      "/crm",
      jsonValidator<UpsertCrmContactInput>((body) => ({
        handle: asRequiredString(body, "handle"),
        displayName: asNullableString(body, "displayName"),
        isMutual: asOptBoolean(body, "isMutual"),
        isDailyReplyTarget: asOptBoolean(body, "isDailyReplyTarget"),
        topicPillarId: asNullableString(body, "topicPillarId"),
        buildingWhatNotes: asOptString(body, "buildingWhatNotes"),
      })),
      (c) => {
        try {
          const contact = ctx.getDb().repos.engagement.upsertCrmContact(c.req.valid("json"));
          ctx.emitMutation("audience_crm", "upsert", contact.id);
          return c.json({ contact }, 200);
        } catch (error) {
          return handleRouteError(c, error);
        }
      },
    )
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

function createTriageRoutes(ctx: ServerContext) {
  return new Hono()
    .get(
      "/triage",
      queryValidator((q): { readonly bucket?: CriticTriageBucket } => ({
        bucket:
          parseNullableEnum(
            asQueryString(q, "bucket"),
            CRITIC_TRIAGE_BUCKETS,
            "critic triage bucket",
          ) ?? undefined,
      })),
      (c) =>
        c.json(
          { items: ctx.getDb().repos.engagement.listCriticTriage(c.req.valid("query").bucket) },
          200,
        ),
    )
    .post(
      "/triage/classify",
      jsonValidator<TriageClassifyRequest>((body) => ({
        commentText: asRequiredString(body, "commentText"),
        isAbusiveOverride: asOptBoolean(body, "isAbusiveOverride"),
      })),
      (c) => {
        const input = c.req.valid("json");
        return c.json(
          triageCriticComment({
            text: input.commentText,
            isAbusiveOverride: input.isAbusiveOverride,
          }),
          200,
        );
      },
    );
}

function createQuoteCoachRoutes() {
  return new Hono().post(
    "/quote-coach",
    jsonValidator<QuoteCoachRequest>((body) => ({
      quoteText: asRequiredString(body, "quoteText"),
      quotePostUrl: asOptString(body, "quotePostUrl"),
      sourceAgeMinutes: asOptNumber(body, "sourceAgeMinutes"),
      sourceIsClimbing: asOptBoolean(body, "sourceIsClimbing"),
      topic: asOptString(body, "topic"),
      topicHasPulse: asOptBoolean(body, "topicHasPulse"),
      canStayForFirst20Replies: asOptBoolean(body, "canStayForFirst20Replies"),
    })),
    (c) => {
      const input = c.req.valid("json");
      const validation = validateMovingTrainQuote({
        sourceAgeMinutes: input.sourceAgeMinutes ?? 30,
        sourceIsClimbing: input.sourceIsClimbing ?? true,
        topic: input.topic ?? "building",
        topicHasPulse: input.topicHasPulse,
        quoteText: input.quoteText,
        canStayForFirst20Replies: input.canStayForFirst20Replies ?? true,
      });
      return c.json(
        {
          validation,
          intentUrl:
            input.quotePostUrl === undefined
              ? null
              : buildQuoteIntentUrl({ quotePostUrl: input.quotePostUrl, text: input.quoteText }),
        },
        200,
      );
    },
  );
}

export function createRadarRoutes(ctx: ServerContext) {
  return new Hono()
    .route("/", createReplyRoutes(ctx))
    .route("/", createCrmRoutes(ctx))
    .route("/", createTriageRoutes(ctx))
    .route("/", createQuoteCoachRoutes());
}
