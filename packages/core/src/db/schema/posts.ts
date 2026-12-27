import { sql } from "drizzle-orm";
import {
  type AnySQLiteColumn,
  check,
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import type {
  CommentMineClusterType,
  FiveChecksState,
  HookArchetypeId,
  PostKind,
  PostShape,
  PostStatus,
  SfGrade,
  VisualAssetSpec,
  VisualAssetTemplate,
} from "../types.js";
import { nowUtcSql } from "./common.js";
import { storyBank, topicPillars } from "./profile.js";

/**
 * 6. Posts & derivatives (scratch_24h -> spaced_queue [5-check gated] -> published -> archived).
 * Enforces no passive Drafts graveyard and requires gate_passed=1 for spaced_queue.
 */
export const posts = sqliteTable(
  "posts",
  {
    id: text("id").primaryKey(),
    status: text("status").$type<PostStatus>().notNull().default("scratch_24h"),
    kind: text("kind").$type<PostKind>().notNull().default("original"),
    shape: text("shape").$type<PostShape | null>(),
    topicPillarId: text("topic_pillar_id").references(() => topicPillars.id, {
      onDelete: "set null",
    }),
    storyId: text("story_id").references(() => storyBank.id, {
      onDelete: "set null",
    }),
    hookArchetype: text("hook_archetype").$type<HookArchetypeId | null>(),
    starterId: text("starter_id"),
    parentPostId: text("parent_post_id").references((): AnySQLiteColumn => posts.id, {
      onDelete: "set null",
    }),
    seriesName: text("series_name"),
    seriesPart: integer("series_part"),
    v2BridgeReplyId: text("v2_bridge_reply_id"),
    rawDraft: text("raw_draft").notNull().default(""),
    body: text("body").notNull().default(""),
    seededFirstComment: text("seeded_first_comment"),
    splitLinkReply: text("split_link_reply"),
    deliberateOmission: text("deliberate_omission"),
    sendabilityWho: text("sendability_who"),
    sendabilityWhy: text("sendability_why"),
    fiveChecksJson: text("five_checks_json", { mode: "json" }).$type<FiveChecksState | null>(),
    gatePassed: integer("gate_passed", { mode: "boolean" }).notNull().default(false),
    readAloudConfirmed: integer("read_aloud_confirmed", { mode: "boolean" })
      .notNull()
      .default(false),
    sfGrade: text("sf_grade").$type<SfGrade | null>(),
    numericQaVerified: integer("numeric_qa_verified", { mode: "boolean" }).notNull().default(false),
    sequenceNumber: integer("sequence_number"),
    batchNumber: integer("batch_number"),
    scratchExpiresAt: text("scratch_expires_at"),
    scheduledFor: text("scheduled_for"),
    publishedAt: text("published_at"),
    ttlExpiresAt: text("ttl_expires_at"),
    auditionEndsAt: text("audition_ends_at"),
    xPostId: text("x_post_id"),
    quotedXPostId: text("quoted_x_post_id"),
    views: integer("views").notNull().default(0),
    followerImpressions: integer("follower_impressions").notNull().default(0),
    nonFollowerImpressions: integer("non_follower_impressions").notNull().default(0),
    qualifiedImpressions: integer("qualified_impressions").notNull().default(0),
    profileVisits: integer("profile_visits").notNull().default(0),
    copyLinks: integer("copy_links").notNull().default(0),
    likes: integer("likes").notNull().default(0),
    replies: integer("replies").notNull().default(0),
    reposts: integer("reposts").notNull().default(0),
    quotes: integer("quotes").notNull().default(0),
    bookmarks: integer("bookmarks").notNull().default(0),
    followsAttributed: integer("follows_attributed").notNull().default(0),
    isResurrectionCandidate: integer("is_resurrection_candidate", { mode: "boolean" })
      .notNull()
      .default(false),
    retryCount: integer("retry_count").notNull().default(0),
    nextRetryAt: text("next_retry_at"),
    createdAt: text("created_at").notNull().default(nowUtcSql),
    updatedAt: text("updated_at").notNull().default(nowUtcSql),
  },
  (table) => [
    check(
      "posts_status_chk",
      sql`${table.status} IN ('scratch_24h', 'spaced_queue', 'published', 'archived')`,
    ),
    check(
      "posts_kind_chk",
      sql`${table.kind} IN ('original', 'quote', 'v2', 'self_quote', 'intro', 'lets_connect')`,
    ),
    check(
      "posts_shape_chk",
      sql`${table.shape} IS NULL OR ${table.shape} IN ('list', 'two_answer_question', 'before_after', 'photo_one_line', 'ranking', 'tiny_story_dialogue', 'table', 'wrong_instruction', 'price_breakdown', 'letter_to_someone', 'quadrant_chart', 'other')`,
    ),
    check(
      "posts_hook_archetype_chk",
      sql`${table.hookArchetype} IS NULL OR ${table.hookArchetype} IN ('uncomfortable_number', 'confession', 'mirror_question', 'unfair_ranking', 'wrong_instruction', 'serious_silly_voice', 'little_scene', 'ready_made_result')`,
    ),
    check("posts_sf_grade_chk", sql`${table.sfGrade} IS NULL OR ${table.sfGrade} IN ('S', 'F')`),
    check(
      "posts_spaced_queue_gate_chk",
      sql`${table.status} != 'spaced_queue' OR ${table.gatePassed} = 1`,
    ),
    check(
      "posts_quote_no_audition_chk",
      sql`${table.kind} NOT IN ('quote', 'self_quote') OR ${table.auditionEndsAt} IS NULL`,
    ),
    check("posts_batch_number_chk", sql`${table.batchNumber} IS NULL OR ${table.batchNumber} >= 1`),
    check("posts_retry_count_chk", sql`${table.retryCount} BETWEEN 0 AND 3`),
    index("posts_status_idx").on(table.status),
    index("posts_batch_number_idx").on(table.batchNumber),
    index("posts_published_at_idx").on(table.publishedAt),
    index("posts_parent_post_idx").on(table.parentPostId),
    index("posts_topic_pillar_idx").on(table.topicPillarId),
    index("posts_resurrection_idx").on(table.isResurrectionCandidate),
    uniqueIndex("posts_x_post_id_uidx")
      .on(table.xPostId)
      .where(sql`${table.xPostId} IS NOT NULL`),
    uniqueIndex("posts_sequence_number_uidx")
      .on(table.sequenceNumber)
      .where(sql`${table.sequenceNumber} IS NOT NULL`),
  ],
);

/**
 * 7. Forced 5-Line Hook Lab candidates per post (slots 1..5).
 */
export const hookCandidates = sqliteTable(
  "hook_candidates",
  {
    id: text("id").primaryKey(),
    postId: text("post_id")
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    slot: integer("slot").notNull(),
    text: text("text").notNull(),
    archetype: text("archetype").$type<HookArchetypeId | null>(),
    selected: integer("selected", { mode: "boolean" }).notNull().default(false),
    redTeamNotes: text("red_team_notes"),
    createdAt: text("created_at").notNull().default(nowUtcSql),
    updatedAt: text("updated_at").notNull().default(nowUtcSql),
  },
  (table) => [
    check("hook_candidates_slot_chk", sql`${table.slot} BETWEEN 1 AND 5`),
    check(
      "hook_candidates_archetype_chk",
      sql`${table.archetype} IS NULL OR ${table.archetype} IN ('uncomfortable_number', 'confession', 'mirror_question', 'unfair_ranking', 'wrong_instruction', 'serious_silly_voice', 'little_scene', 'ready_made_result')`,
    ),
    uniqueIndex("hook_candidates_post_slot_uidx").on(table.postId, table.slot),
    uniqueIndex("hook_candidates_post_selected_uidx")
      .on(table.postId)
      .where(sql`${table.selected} = 1`),
  ],
);

/**
 * 8. 2,000x2,000px Visual Shape Engine assets & carousel slides.
 */
export const visualAssets = sqliteTable(
  "visual_assets",
  {
    id: text("id").primaryKey(),
    postId: text("post_id").references(() => posts.id, { onDelete: "set null" }),
    templateType: text("template_type").$type<VisualAssetTemplate>().notNull(),
    title: text("title").notNull(),
    specJson: text("spec_json", { mode: "json" }).$type<VisualAssetSpec>().notNull(),
    watermarkHandle: text("watermark_handle").notNull(),
    disclaimerText: text("disclaimer_text").notNull().default(""),
    widthPx: integer("width_px").notNull().default(2000),
    heightPx: integer("height_px").notNull().default(2000),
    renderedPngPath: text("rendered_png_path"),
    carouselSlideOrder: integer("carousel_slide_order").notNull().default(1),
    numericQaVerified: integer("numeric_qa_verified", { mode: "boolean" }).notNull().default(false),
    createdAt: text("created_at").notNull().default(nowUtcSql),
    updatedAt: text("updated_at").notNull().default(nowUtcSql),
  },
  (table) => [
    check(
      "visual_assets_template_chk",
      sql`${table.templateType} IN ('quadrant', 'unfair_ranking', 'before_after', 'price_breakdown', 'table', 'field_guide_slide')`,
    ),
    check("visual_assets_dimensions_chk", sql`${table.widthPx} > 0 AND ${table.heightPx} > 0`),
    check("visual_assets_slide_order_chk", sql`${table.carouselSlideOrder} >= 1`),
    index("visual_assets_post_idx").on(table.postId),
  ],
);

/**
 * 9. V2 Same-Day Comment Mines ("you forgot" gaps & "this is wrong because" objections).
 */
export const v2CommentMines = sqliteTable(
  "v2_comment_mines",
  {
    id: text("id").primaryKey(),
    sourcePostId: text("source_post_id")
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    v2PostId: text("v2_post_id").references(() => posts.id, { onDelete: "set null" }),
    clusterType: text("cluster_type").$type<CommentMineClusterType>().notNull(),
    clusterLabel: text("cluster_label").notNull(),
    commentCount: integer("comment_count").notNull().default(1),
    sampleCommentsJson: text("sample_comments_json", { mode: "json" })
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'`),
    includedInV2: integer("included_in_v2", { mode: "boolean" }).notNull().default(false),
    createdAt: text("created_at").notNull().default(nowUtcSql),
    updatedAt: text("updated_at").notNull().default(nowUtcSql),
  },
  (table) => [
    check(
      "v2_comment_mines_cluster_type_chk",
      sql`${table.clusterType} IN ('you_forgot', 'this_is_wrong', 'best_story', 'question')`,
    ),
    check("v2_comment_mines_count_chk", sql`${table.commentCount} >= 0`),
    index("v2_comment_mines_source_idx").on(table.sourcePostId),
    index("v2_comment_mines_v2_idx").on(table.v2PostId),
  ],
);
