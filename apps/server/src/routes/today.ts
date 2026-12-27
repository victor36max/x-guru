import {
  QUEST_DAY_STATUSES,
  type QuestDayStatus,
  THIRTY_DAY_QUESTS,
  checkReplyPace,
  evaluateMonthFocusGuard,
  evaluateMutualCircle,
  evaluateQuestProgress,
  evaluateReplyCap,
  selectWeeklyTopBookmarkedPosts,
} from "@x-guru/core";
import type { PostRow, UpdateDailySprintInput } from "@x-guru/core/db";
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
  jsonValidator,
  parseRequiredEnum,
} from "../http-utils.js";

export interface UpdateSprintRequest extends UpdateDailySprintInput {
  readonly sprintDate?: string;
}

export interface AddTomorrowLineRequest {
  readonly sprintDate?: string;
  readonly line: string;
}

export interface UpdateQuestDayRequest {
  readonly status: QuestDayStatus;
  readonly notes?: string | null;
  readonly evidencePostId?: string | null;
}

function buildSprintPatch(body: Record<string, unknown>): UpdateSprintRequest {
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
    sprintDate: asOptString(body, "sprintDate"),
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

const DAY_MS = 86_400_000;

function computeMonthFocusSnapshot(
  profileCreatedAt: string,
  completedQuestDays: number,
  publishedPosts: readonly PostRow[],
  nowMs: number,
) {
  const createdMs = Date.parse(profileCreatedAt);
  const calendarAgeDays = Number.isNaN(createdMs)
    ? 1
    : Math.max(1, Math.floor((nowMs - createdMs) / DAY_MS) + 1);
  const accountAgeDays = Math.max(calendarAgeDays, completedQuestDays);
  const windowCutoffMs = nowMs - 30 * DAY_MS;
  const recentWindowPosts = publishedPosts.filter((post) => {
    const ts = Date.parse(post.publishedAt ?? post.createdAt);
    return !Number.isNaN(ts) && ts >= windowCutoffMs;
  });
  const seriesPostsInWindow = recentWindowPosts.filter(
    (post) => post.seriesName !== null && post.seriesName.trim().length > 0,
  ).length;
  const shapeCounts = new Map<string, number>();
  for (const post of recentWindowPosts) {
    if (post.shape !== null) {
      shapeCounts.set(post.shape, (shapeCounts.get(post.shape) ?? 0) + 1);
    }
  }
  let topShape: string | null = null;
  let winningShapePostsInWindow = 0;
  for (const [shape, count] of shapeCounts.entries()) {
    if (count > winningShapePostsInWindow) {
      topShape = shape;
      winningShapePostsInWindow = count;
    }
  }
  const evaluation = evaluateMonthFocusGuard({
    accountAgeDays,
    totalPostsInWindow: recentWindowPosts.length,
    seriesPostsInWindow,
    winningShapePostsInWindow,
    offFormatSideProjectsStarted: 0,
  });
  return {
    accountAgeDays,
    totalPostsInWindow: recentWindowPosts.length,
    seriesPostsInWindow,
    winningShapePostsInWindow,
    topShape,
    evaluation,
  };
}

function mapTodayRecentPosts(published: readonly PostRow[]) {
  return published.slice(0, 15).map((post) => ({
    id: post.id,
    bodyPreview: post.body.slice(0, 120),
    views: post.views,
    likes: post.likes,
    replies: post.replies,
    bookmarks: post.bookmarks,
    publishedAt: post.publishedAt,
    shape: post.shape,
    seriesName: post.seriesName,
  }));
}

function buildTodayPayload(ctx: ServerContext) {
  const db = ctx.getDb();
  const nowDate = ctx.now();
  const nowIso = nowDate.toISOString();
  const nowMs = nowDate.getTime();
  const todayDate = nowIso.slice(0, 10);
  const sprint = db.repos.operations.getOrCreateDailySprint(todayDate);
  const completedDays = db.repos.operations
    .getQuestProgress()
    .filter((r) => r.status === "completed")
    .map((r) => r.dayNumber);
  const profile = db.repos.profile.getOrCreateProfile();
  const published = db.repos.posts.listPosts({ status: "published" });
  const replyTimestamps = db.repos.engagement
    .listRepliesByDate(todayDate)
    .filter((row) => row.criticTriageBucket !== "mute")
    .map((row) => Date.parse(row.repliedAt))
    .filter((ms) => !Number.isNaN(ms));
  const live = ctx.computeLiveSnapshot();
  const mutualStats = db.repos.engagement.getMutualCircleStats(nowIso);
  return {
    sprint,
    questSummary: evaluateQuestProgress(completedDays),
    live,
    expiredScratch: db.repos.posts.listExpiredScratchPosts(nowIso),
    selfQuoteDue: db.repos.posts.listSelfQuoteDuePosts(nowIso),
    mutualCircle: evaluateMutualCircle({
      ...mutualStats,
      followingCount: profile.followingCount,
    }),
    topBookmarks: selectWeeklyTopBookmarkedPosts(published, nowMs),
    replyPace: {
      cap: evaluateReplyCap(live.dailyReplyCap.count),
      pace: checkReplyPace(replyTimestamps, nowMs),
    },
    recentPosts: mapTodayRecentPosts(published),
    monthFocus: computeMonthFocusSnapshot(
      profile.createdAt,
      completedDays.length,
      published,
      nowMs,
    ),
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

function parseQuestDayBody(body: Record<string, unknown>): UpdateQuestDayRequest {
  return {
    status: parseRequiredEnum(asRequiredString(body, "status"), QUEST_DAY_STATUSES, "quest status"),
    notes: asNullableString(body, "notes"),
    evidencePostId: asNullableString(body, "evidencePostId"),
  };
}

export function createTodayRoutes(ctx: ServerContext) {
  return new Hono()
    .get("/", (c) => c.json(buildTodayPayload(ctx), 200))
    .patch("/sprint", jsonValidator<UpdateSprintRequest>(buildSprintPatch), (c) => {
      try {
        const { sprintDate, ...patch } = c.req.valid("json");
        const date = sprintDate ?? ctx.now().toISOString().slice(0, 10);
        const sprint = ctx.getDb().repos.operations.updateDailySprint(date, patch);
        ctx.emitMutation("daily_sprints", "update", sprint.id);
        return c.json({ sprint }, 200);
      } catch (error) {
        return handleRouteError(c, error);
      }
    })
    .post(
      "/tomorrow-lines",
      jsonValidator<AddTomorrowLineRequest>((body) => ({
        sprintDate: asOptString(body, "sprintDate"),
        line: asRequiredString(body, "line"),
      })),
      (c) => {
        try {
          const { sprintDate, line } = c.req.valid("json");
          const date = sprintDate ?? ctx.now().toISOString().slice(0, 10);
          const sprint = ctx.getDb().repos.operations.addTomorrowLine(date, line);
          ctx.emitMutation("daily_sprints", "add_tomorrow_line", sprint.id);
          return c.json({ sprint }, 201);
        } catch (error) {
          return handleRouteError(c, error);
        }
      },
    )
    .get("/quest", (c) => c.json(buildQuestListPayload(ctx), 200))
    .patch("/quest/:day", jsonValidator<UpdateQuestDayRequest>(parseQuestDayBody), (c) => {
      try {
        const dayNumber = Number(c.req.param("day"));
        if (!Number.isInteger(dayNumber)) {
          throw new ValidationError("Quest day must be an integer between 1 and 30.");
        }
        const day = ctx.getDb().repos.operations.updateQuestDay(dayNumber, c.req.valid("json"));
        ctx.emitMutation("quest_progress", "update", String(dayNumber));
        return c.json({ day }, 200);
      } catch (error) {
        return handleRouteError(c, error);
      }
    });
}
