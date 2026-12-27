import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import type {
  CreatorStudioState,
  ExperimentRepairKey,
  ExperimentStatus,
  ExperimentTopicTest,
  HealthAuditStep,
  PlanTier,
  PostShape,
  ShadowbanAuditState,
  XApiTrigger,
} from "../types.js";
import { nowUtcSql } from "./common.js";
import { posts } from "./posts.js";

/**
 * 14. Active 1-Variable 10-Post Experiment Lock & Ch 13 Stall Diagnosis tracker.
 * Partial unique index enforces at most 1 active experiment at a time.
 */
export const experiments = sqliteTable(
  "experiments",
  {
    id: text("id").primaryKey(),
    status: text("status").$type<ExperimentStatus>().notNull().default("active"),
    repairRowKey: text("repair_row_key").$type<ExperimentRepairKey>().notNull(),
    hypothesis: text("hypothesis").notNull(),
    variableChanged: text("variable_changed").notNull(),
    lockedShape: text("locked_shape").$type<PostShape | null>(),
    topicTestsJson: text("topic_tests_json", { mode: "json" })
      .$type<ExperimentTopicTest[]>()
      .notNull()
      .default(sql`'[]'`),
    postIdsJson: text("post_ids_json", { mode: "json" })
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'`),
    postsCounted: integer("posts_counted").notNull().default(0),
    targetPosts: integer("target_posts").notNull().default(10),
    beforeMedian: real("before_median"),
    afterMedian: real("after_median"),
    startedAt: text("started_at").notNull().default(nowUtcSql),
    completedAt: text("completed_at"),
    createdAt: text("created_at").notNull().default(nowUtcSql),
    updatedAt: text("updated_at").notNull().default(nowUtcSql),
  },
  (table) => [
    check("experiments_status_chk", sql`${table.status} IN ('active', 'completed', 'aborted')`),
    check(
      "experiments_repair_row_key_chk",
      sql`${table.repairRowKey} IN ('under_200_views', 'views_fine_no_follows', 'saved_low_views', 'likes_no_replies', 'same_ten_people', 'one_hit_then_nothing', 'sudden_drop_near_zero', 'hate_opening_app', 'stall_diagnosis')`,
    ),
    check(
      "experiments_locked_shape_chk",
      sql`${table.lockedShape} IS NULL OR ${table.lockedShape} IN ('list', 'two_answer_question', 'before_after', 'photo_one_line', 'ranking', 'tiny_story_dialogue', 'table', 'wrong_instruction', 'price_breakdown', 'letter_to_someone', 'quadrant_chart', 'other')`,
    ),
    check(
      "experiments_posts_counted_chk",
      sql`${table.postsCounted} >= 0 AND ${table.postsCounted} <= ${table.targetPosts}`,
    ),
    check("experiments_target_posts_chk", sql`${table.targetPosts} >= 1`),
    uniqueIndex("experiments_single_active_uidx")
      .on(table.status)
      .where(sql`${table.status} = 'active'`),
  ],
);

/**
 * 15. Weekly 5-Number Health Check (ordered stop-at-first-No), 6-Step Shadowban Self-Audit,
 * and Creator Studio Day-0 paperwork + 42d retry date + payout log.
 */
export const healthAudits = sqliteTable(
  "health_audits",
  {
    id: text("id").primaryKey(),
    auditDate: text("audit_date").notNull(),
    planTier: text("plan_tier").$type<PlanTier>().notNull().default("free"),
    hasLabelsOrNotices: integer("has_labels_or_notices", { mode: "boolean" })
      .notNull()
      .default(false),
    medianViewsPerPost: real("median_views_per_post").notNull().default(0),
    engagementRatePct: real("engagement_rate_pct").notNull().default(0),
    nonFollowerRepliesPresent: integer("non_follower_replies_present", { mode: "boolean" })
      .notNull()
      .default(false),
    profileVisitsWeekly: integer("profile_visits_weekly").notNull().default(0),
    profileVisitsGrowing: integer("profile_visits_growing", { mode: "boolean" })
      .notNull()
      .default(false),
    newFollowersWeekly: integer("new_followers_weekly").notNull().default(0),
    followersRisingWeekly: integer("followers_rising_weekly", { mode: "boolean" })
      .notNull()
      .default(false),
    firstFailingStep: text("first_failing_step")
      .$type<HealthAuditStep>()
      .notNull()
      .default("status"),
    shadowbanStepsJson: text("shadowban_steps_json", { mode: "json" })
      .$type<ShadowbanAuditState>()
      .notNull(),
    creatorStudioJson: text("creator_studio_json", { mode: "json" })
      .$type<CreatorStudioState>()
      .notNull(),
    notes: text("notes"),
    createdAt: text("created_at").notNull().default(nowUtcSql),
    updatedAt: text("updated_at").notNull().default(nowUtcSql),
  },
  (table) => [
    check(
      "health_audits_plan_tier_chk",
      sql`${table.planTier} IN ('free', 'premium', 'premium_plus')`,
    ),
    check(
      "health_audits_first_failing_step_chk",
      sql`${table.firstFailingStep} IN ('status', 'reach', 'engagement', 'profile_visits', 'follows', 'healthy')`,
    ),
    index("health_audits_date_idx").on(table.auditDate),
  ],
);

/**
 * 16. Off-Platform UTM & Product Conversion Log (bio/product funnel & paid placements).
 */
export const offPlatformConversions = sqliteTable(
  "off_platform_conversions",
  {
    id: text("id").primaryKey(),
    sourcePostId: text("source_post_id").references(() => posts.id, { onDelete: "set null" }),
    destinationUrl: text("destination_url").notNull(),
    utmCampaign: text("utm_campaign"),
    clicks: integer("clicks").notNull().default(0),
    signups: integer("signups").notNull().default(0),
    revenueUsd: real("revenue_usd").notNull().default(0),
    notes: text("notes"),
    recordedAt: text("recorded_at").notNull().default(nowUtcSql),
    createdAt: text("created_at").notNull().default(nowUtcSql),
    updatedAt: text("updated_at").notNull().default(nowUtcSql),
  },
  (table) => [
    check("off_platform_conversions_clicks_chk", sql`${table.clicks} >= 0`),
    check("off_platform_conversions_signups_chk", sql`${table.signups} >= 0`),
    index("off_platform_conversions_post_idx").on(table.sourcePostId),
    index("off_platform_conversions_recorded_idx").on(table.recordedAt),
  ],
);

/**
 * 17. Credit-safe X API Call Ledger (100% transparent per-call budget tracking).
 */
export const xApiLedger = sqliteTable(
  "x_api_ledger",
  {
    id: text("id").primaryKey(),
    ledgerDate: text("ledger_date").notNull(),
    endpoint: text("endpoint").notNull(),
    method: text("method").notNull().default("GET"),
    estimatedUnits: integer("estimated_units").notNull().default(1),
    cacheHit: integer("cache_hit", { mode: "boolean" }).notNull().default(false),
    triggeredBy: text("triggered_by").$type<XApiTrigger>().notNull(),
    statusCode: integer("status_code"),
    timestamp: text("timestamp").notNull().default(nowUtcSql),
  },
  (table) => [
    check("x_api_ledger_units_chk", sql`${table.estimatedUnits} >= 0`),
    check(
      "x_api_ledger_trigger_chk",
      sql`${table.triggeredBy} IN ('manual_ui', 'cli', 'agent', 'mcp')`,
    ),
    index("x_api_ledger_date_idx").on(table.ledgerDate, table.timestamp),
  ],
);
