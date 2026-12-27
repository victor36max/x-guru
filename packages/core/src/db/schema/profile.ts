import { sql } from "drizzle-orm";
import { check, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import type {
  AccountStage,
  AvailabilityWindow,
  ByokLlmConfig,
  InterviewStatus,
  InterviewTurn,
  PlanTier,
  TopicPillarCategory,
} from "../types.js";
import { nowUtcSql } from "./common.js";

/**
 * 1. Singleton account profile & operational configuration.
 * X API defaults to ON (true) for credit-safe manual sync (zero background polling).
 */
export const accountProfile = sqliteTable(
  "account_profile",
  {
    id: text("id").primaryKey().default("default"),
    handle: text("handle").notNull().default(""),
    planTier: text("plan_tier").$type<PlanTier>().notNull().default("free"),
    followerCount: integer("follower_count").notNull().default(0),
    followingCount: integer("following_count").notNull().default(0),
    verifiedFollowerCount: integer("verified_follower_count").notNull().default(0),
    bio: text("bio").notNull().default(""),
    avatarPath: text("avatar_path"),
    pinnedPostId: text("pinned_post_id"),
    offlineAnchor: text("offline_anchor").notNull().default(""),
    currentStage: text("current_stage").$type<AccountStage>().notNull().default("pre_1k"),
    xApiEnabled: integer("x_api_enabled", { mode: "boolean" }).notNull().default(true),
    lastXSyncAt: text("last_x_sync_at"),
    dailyCreditBudget: integer("daily_credit_budget").notNull().default(20),
    byokLlmConfigJson: text("byok_llm_config_json", { mode: "json" }).$type<ByokLlmConfig | null>(),
    availabilityWindowsJson: text("availability_windows_json", { mode: "json" })
      .$type<AvailabilityWindow[]>()
      .notNull()
      .default(sql`'[]'`),
    createdAt: text("created_at").notNull().default(nowUtcSql),
    updatedAt: text("updated_at").notNull().default(nowUtcSql),
  },
  (table) => [
    check(
      "account_profile_plan_tier_chk",
      sql`${table.planTier} IN ('free', 'premium', 'premium_plus')`,
    ),
    check(
      "account_profile_stage_chk",
      sql`${table.currentStage} IN ('pre_1k', '1k_10k', '10k_plus')`,
    ),
    check("account_profile_followers_chk", sql`${table.followerCount} >= 0`),
    check("account_profile_following_chk", sql`${table.followingCount} >= 0`),
    check("account_profile_verified_followers_chk", sql`${table.verifiedFollowerCount} >= 0`),
    check("account_profile_credit_budget_chk", sql`${table.dailyCreditBudget} >= 0`),
  ],
);

/**
 * 2. Strict 3-Topic Pillar Lock (slots 1..3; partial unique index enforces <= 3 active pillars).
 */
export const topicPillars = sqliteTable(
  "topic_pillars",
  {
    id: text("id").primaryKey(),
    slot: integer("slot").notNull(),
    label: text("label").notNull(),
    category: text("category").$type<TopicPillarCategory>().notNull().default("custom"),
    isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
    createdAt: text("created_at").notNull().default(nowUtcSql),
    updatedAt: text("updated_at").notNull().default(nowUtcSql),
  },
  (table) => [
    check("topic_pillars_slot_chk", sql`${table.slot} BETWEEN 1 AND 3`),
    check(
      "topic_pillars_category_chk",
      sql`${table.category} IN ('money', 'love', 'arguing', 'custom')`,
    ),
    uniqueIndex("topic_pillars_active_slot_uidx")
      .on(table.slot)
      .where(sql`${table.isActive} = 1`),
  ],
);

/**
 * 3. Text-based Life Interview sessions (supports rough/bilingual brain-dumps).
 */
export const interviewSessions = sqliteTable(
  "interview_sessions",
  {
    id: text("id").primaryKey(),
    title: text("title").notNull(),
    sourceLanguage: text("source_language").notNull().default("en"),
    starterQuestionIndex: integer("starter_question_index"),
    turnsJson: text("turns_json", { mode: "json" })
      .$type<InterviewTurn[]>()
      .notNull()
      .default(sql`'[]'`),
    status: text("status").$type<InterviewStatus>().notNull().default("in_progress"),
    createdAt: text("created_at").notNull().default(nowUtcSql),
    updatedAt: text("updated_at").notNull().default(nowUtcSql),
  },
  (table) => [
    check("interview_sessions_status_chk", sql`${table.status} IN ('in_progress', 'completed')`),
    check(
      "interview_sessions_starter_q_chk",
      sql`${table.starterQuestionIndex} IS NULL OR ${table.starterQuestionIndex} BETWEEN 1 AND 10`,
    ),
  ],
);

/**
 * 4. Personal Story Bank — atomic lived-life cards extracted from interviews or notes.
 */
export const storyBank = sqliteTable(
  "story_bank",
  {
    id: text("id").primaryKey(),
    interviewSessionId: text("interview_session_id").references(() => interviewSessions.id, {
      onDelete: "set null",
    }),
    topicPillarId: text("topic_pillar_id").references(() => topicPillars.id, {
      onDelete: "set null",
    }),
    title: text("title").notNull(),
    rawNote: text("raw_note").notNull(),
    sharpDetail: text("sharp_detail").notNull(),
    onlyIKnowFact: text("only_i_know_fact").notNull(),
    usedCount: integer("used_count").notNull().default(0),
    createdAt: text("created_at").notNull().default(nowUtcSql),
    updatedAt: text("updated_at").notNull().default(nowUtcSql),
  },
  (table) => [
    check("story_bank_used_count_chk", sql`${table.usedCount} >= 0`),
    index("story_bank_topic_pillar_idx").on(table.topicPillarId),
    index("story_bank_session_idx").on(table.interviewSessionId),
  ],
);

/**
 * 5. Versioned 4-Line Intros (10:00 lock timer + performance history).
 */
export const introVersions = sqliteTable(
  "intro_versions",
  {
    id: text("id").primaryKey(),
    versionNumber: integer("version_number").notNull(),
    line1Number: text("line1_number").notNull(),
    line2Role: text("line2_role").notNull(),
    line3Splinter: text("line3_splinter").notNull(),
    line4Who: text("line4_who").notNull(),
    durationSec: integer("duration_sec").notNull().default(0),
    xPostId: text("x_post_id"),
    views: integer("views").notNull().default(0),
    replies: integer("replies").notNull().default(0),
    bookmarks: integer("bookmarks").notNull().default(0),
    followsGained: integer("follows_gained").notNull().default(0),
    isPinned: integer("is_pinned", { mode: "boolean" }).notNull().default(false),
    createdAt: text("created_at").notNull().default(nowUtcSql),
    updatedAt: text("updated_at").notNull().default(nowUtcSql),
  },
  (table) => [
    check("intro_versions_version_chk", sql`${table.versionNumber} >= 1`),
    check("intro_versions_duration_chk", sql`${table.durationSec} >= 0`),
    uniqueIndex("intro_versions_version_uidx").on(table.versionNumber),
    uniqueIndex("intro_versions_pinned_uidx")
      .on(table.isPinned)
      .where(sql`${table.isPinned} = 1`),
  ],
);
