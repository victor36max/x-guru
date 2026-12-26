import { sql } from "drizzle-orm";
import { check, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import type {
  CriticTriageBucket,
  DailySprintSlots,
  QuestDayStatus,
  QuestPhase,
  ReplyScaffold,
} from "../types.js";
import { posts } from "./posts.js";
import { topicPillars } from "./profile.js";

const nowUtcSql = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;

/**
 * 10. Reply log enforcing the <80/day anti-shadowban cap, pace tracking, 4x mutual priority,
 * standalone scaffolds, and 3-bucket critic triage.
 */
export const replyLog = sqliteTable(
  "reply_log",
  {
    id: text("id").primaryKey(),
    replyDate: text("reply_date").notNull(),
    targetHandle: text("target_handle").notNull(),
    targetXPostId: text("target_x_post_id"),
    targetPostUrl: text("target_post_url"),
    replyBody: text("reply_body").notNull(),
    scaffoldUsed: text("scaffold_used").$type<ReplyScaffold | null>(),
    isMutual: integer("is_mutual", { mode: "boolean" }).notNull().default(false),
    isStrangerRoom: integer("is_stranger_room", { mode: "boolean" }).notNull().default(false),
    isMovingTrain: integer("is_moving_train", { mode: "boolean" }).notNull().default(false),
    criticTriageBucket: text("critic_triage_bucket").$type<CriticTriageBucket | null>(),
    sourcePostId: text("source_post_id").references(() => posts.id, { onDelete: "set null" }),
    dwellSeconds: integer("dwell_seconds"),
    repliedAt: text("replied_at").notNull().default(nowUtcSql),
    createdAt: text("created_at").notNull().default(nowUtcSql),
  },
  (table) => [
    check(
      "reply_log_scaffold_chk",
      sql`${table.scaffoldUsed} IS NULL OR ${table.scaffoldUsed} IN ('number', 'exception', 'question', 'joke', 'story')`,
    ),
    check(
      "reply_log_critic_bucket_chk",
      sql`${table.criticTriageBucket} IS NULL OR ${table.criticTriageBucket} IN ('funny', 'precise', 'mute')`,
    ),
    check("reply_log_dwell_chk", sql`${table.dwellSeconds} IS NULL OR ${table.dwellSeconds} >= 0`),
    index("reply_log_date_idx").on(table.replyDate, table.repliedAt),
    index("reply_log_target_handle_idx").on(table.targetHandle),
  ],
);

/**
 * 11. Audience CRM ("Names, Not Views") — recurring regulars, mutuals, daily 5 reply targets,
 * and weekly zero-pitch DM check-ins.
 */
export const audienceCrm = sqliteTable(
  "audience_crm",
  {
    id: text("id").primaryKey(),
    handle: text("handle").notNull(),
    displayName: text("display_name"),
    isMutual: integer("is_mutual", { mode: "boolean" }).notNull().default(false),
    isDailyReplyTarget: integer("is_daily_reply_target", { mode: "boolean" })
      .notNull()
      .default(false),
    topicPillarId: text("topic_pillar_id").references(() => topicPillars.id, {
      onDelete: "set null",
    }),
    interactionsCount: integer("interactions_count").notNull().default(0),
    lastInteractionAt: text("last_interaction_at"),
    lastZeroPitchDmAt: text("last_zero_pitch_dm_at"),
    buildingWhatNotes: text("building_what_notes").notNull().default(""),
    createdAt: text("created_at").notNull().default(nowUtcSql),
    updatedAt: text("updated_at").notNull().default(nowUtcSql),
  },
  (table) => [
    check("audience_crm_interactions_chk", sql`${table.interactionsCount} >= 0`),
    uniqueIndex("audience_crm_handle_uidx").on(table.handle),
    index("audience_crm_interactions_idx").on(table.interactionsCount),
  ],
);

/**
 * 12. Daily 60-minute (20/20/20) sprint cockpit logs, 5-minute snapshot, and tomorrow's 3 lines.
 */
export const dailySprints = sqliteTable(
  "daily_sprints",
  {
    id: text("id").primaryKey(),
    sprintDate: text("sprint_date").notNull(),
    block1Completed: integer("block1_completed", { mode: "boolean" }).notNull().default(false),
    block2Completed: integer("block2_completed", { mode: "boolean" }).notNull().default(false),
    block3Completed: integer("block3_completed", { mode: "boolean" }).notNull().default(false),
    slotsJson: text("slots_json", { mode: "json" }).$type<DailySprintSlots>().notNull(),
    followersSnapshot: integer("followers_snapshot"),
    bestPostId: text("best_post_id").references(() => posts.id, { onDelete: "set null" }),
    oneStrangeThing: text("one_strange_thing"),
    tomorrowThreeLinesJson: text("tomorrow_three_lines_json", { mode: "json" })
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'`),
    offlineAnchorCompleted: integer("offline_anchor_completed", { mode: "boolean" })
      .notNull()
      .default(false),
    createdAt: text("created_at").notNull().default(nowUtcSql),
    updatedAt: text("updated_at").notNull().default(nowUtcSql),
  },
  (table) => [uniqueIndex("daily_sprints_date_uidx").on(table.sprintDate)],
);

/**
 * 13. Stateful Day 1–30 Zero-to-Traction Quest progress.
 */
export const questProgress = sqliteTable(
  "quest_progress",
  {
    dayNumber: integer("day_number").primaryKey(),
    phase: text("phase").$type<QuestPhase>().notNull(),
    status: text("status").$type<QuestDayStatus>().notNull().default("pending"),
    completedAt: text("completed_at"),
    notes: text("notes"),
    evidencePostId: text("evidence_post_id").references(() => posts.id, { onDelete: "set null" }),
    updatedAt: text("updated_at").notNull().default(nowUtcSql),
  },
  (table) => [
    check("quest_progress_day_chk", sql`${table.dayNumber} BETWEEN 1 AND 30`),
    check(
      "quest_progress_phase_chk",
      sql`${table.phase} IN ('get_a_face', 'make_noise', 'find_the_shape', 'ride_it')`,
    ),
    check(
      "quest_progress_status_chk",
      sql`${table.status} IN ('pending', 'in_progress', 'completed', 'skipped')`,
    ),
  ],
);
