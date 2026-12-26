import { QUEST_DAY_STATUSES, THIRTY_DAY_QUESTS, evaluateQuestProgress } from "@x-guru/core";
import type { UpdateDailySprintInput } from "@x-guru/core/db";
import { Hono } from "hono";
import type { ServerContext } from "../context.js";
import {
  ValidationError,
  asNullableString,
  asOptBoolean,
  asOptNumber,
  asOptString,
  asRequiredString,
  asStringArray,
  handleRouteError,
  isPlainRecord,
  parseRequiredEnum,
  readJsonRecord,
} from "../http-utils.js";

function buildSprintPatch(body: Record<string, unknown>): UpdateDailySprintInput {
  const slotsRaw = body["slotsJson"];
  const slotsJson = isPlainRecord(slotsRaw)
    ? {
        readAndSaveDone: asOptBoolean(slotsRaw, "readAndSaveDone") ?? false,
        writeTwoPostsDone: asOptBoolean(slotsRaw, "writeTwoPostsDone") ?? false,
        quoteClimbingDone: asOptBoolean(slotsRaw, "quoteClimbingDone") ?? false,
        answerAndFiveRepliesDone: asOptBoolean(slotsRaw, "answerAndFiveRepliesDone") ?? false,
        dailyLogDone: asOptBoolean(slotsRaw, "dailyLogDone") ?? false,
        tomorrowThreeLinesDone: asOptBoolean(slotsRaw, "tomorrowThreeLinesDone") ?? false,
        minutesSpent: asOptNumber(slotsRaw, "minutesSpent"),
      }
    : undefined;

  const linesRaw = body["tomorrowThreeLinesJson"];
  return {
    block1Completed: asOptBoolean(body, "block1Completed"),
    block2Completed: asOptBoolean(body, "block2Completed"),
    block3Completed: asOptBoolean(body, "block3Completed"),
    slotsJson,
    followersSnapshot:
      body["followersSnapshot"] === null ? null : asOptNumber(body, "followersSnapshot"),
    bestPostId: asNullableString(body, "bestPostId"),
    oneStrangeThing: asNullableString(body, "oneStrangeThing"),
    tomorrowThreeLinesJson: Array.isArray(linesRaw)
      ? asStringArray(body, "tomorrowThreeLinesJson")
      : undefined,
    offlineAnchorCompleted: asOptBoolean(body, "offlineAnchorCompleted"),
  };
}

function buildTodayPayload(ctx: ServerContext) {
  const db = ctx.getDb();
  const nowIso = ctx.now().toISOString();
  const sprint = db.repos.operations.getOrCreateDailySprint(nowIso.slice(0, 10));
  const questRows = db.repos.operations.getQuestProgress();
  const completedDays = questRows.filter((r) => r.status === "completed").map((r) => r.dayNumber);
  return {
    sprint,
    questSummary: evaluateQuestProgress(completedDays),
    live: ctx.computeLiveSnapshot(),
    expiredScratch: db.repos.posts.listExpiredScratchPosts(nowIso),
    selfQuoteDue: db.repos.posts.listSelfQuoteDuePosts(nowIso),
  };
}

function buildQuestListPayload(ctx: ServerContext) {
  const rows = ctx.getDb().repos.operations.getQuestProgress();
  const completedDays = rows.filter((r) => r.status === "completed").map((r) => r.dayNumber);
  const days = [];
  for (const row of rows) {
    days.push({
      ...row,
      definition: THIRTY_DAY_QUESTS.find((d) => d.day === row.dayNumber) ?? null,
    });
  }
  return { summary: evaluateQuestProgress(completedDays), days };
}

function updateQuestDayFromBody(ctx: ServerContext, rawDay: string, body: Record<string, unknown>) {
  const dayNumber = Number(rawDay);
  if (!Number.isInteger(dayNumber)) {
    throw new ValidationError("Quest day must be an integer between 1 and 30.");
  }
  const updated = ctx.getDb().repos.operations.updateQuestDay(dayNumber, {
    status: parseRequiredEnum(asRequiredString(body, "status"), QUEST_DAY_STATUSES, "quest status"),
    notes: asNullableString(body, "notes"),
    evidencePostId: asNullableString(body, "evidencePostId"),
  });
  ctx.emitMutation("quest_progress", "update", String(dayNumber));
  return updated;
}

export function createTodayRoutes(ctx: ServerContext) {
  return new Hono()
    .get("/", (c) => c.json(buildTodayPayload(ctx), 200))
    .patch("/sprint", async (c) => {
      try {
        const body = await readJsonRecord(c);
        const date = asOptString(body, "sprintDate") ?? ctx.now().toISOString().slice(0, 10);
        const sprint = ctx.getDb().repos.operations.updateDailySprint(date, buildSprintPatch(body));
        ctx.emitMutation("daily_sprints", "update", sprint.id);
        return c.json({ sprint }, 200);
      } catch (error) {
        return handleRouteError(c, error);
      }
    })
    .post("/tomorrow-lines", async (c) => {
      try {
        const body = await readJsonRecord(c);
        const date = asOptString(body, "sprintDate") ?? ctx.now().toISOString().slice(0, 10);
        const sprint = ctx
          .getDb()
          .repos.operations.addTomorrowLine(date, asRequiredString(body, "line"));
        ctx.emitMutation("daily_sprints", "add_tomorrow_line", sprint.id);
        return c.json({ sprint }, 201);
      } catch (error) {
        return handleRouteError(c, error);
      }
    })
    .get("/quest", (c) => c.json(buildQuestListPayload(ctx), 200))
    .patch("/quest/:day", async (c) => {
      try {
        return c.json(
          { day: updateQuestDayFromBody(ctx, c.req.param("day"), await readJsonRecord(c)) },
          200,
        );
      } catch (error) {
        return handleRouteError(c, error);
      }
    });
}
