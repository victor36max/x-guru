CREATE TABLE `account_profile` (
	`id` text PRIMARY KEY DEFAULT 'default' NOT NULL,
	`handle` text DEFAULT '' NOT NULL,
	`plan_tier` text DEFAULT 'free' NOT NULL,
	`follower_count` integer DEFAULT 0 NOT NULL,
	`verified_follower_count` integer DEFAULT 0 NOT NULL,
	`bio` text DEFAULT '' NOT NULL,
	`avatar_path` text,
	`pinned_post_id` text,
	`offline_anchor` text DEFAULT '' NOT NULL,
	`current_stage` text DEFAULT 'pre_1k' NOT NULL,
	`x_api_enabled` integer DEFAULT false NOT NULL,
	`daily_credit_budget` integer DEFAULT 20 NOT NULL,
	`byok_llm_config_json` text,
	`availability_windows_json` text DEFAULT '[]' NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	CONSTRAINT "account_profile_plan_tier_chk" CHECK("account_profile"."plan_tier" IN ('free', 'premium', 'premium_plus')),
	CONSTRAINT "account_profile_stage_chk" CHECK("account_profile"."current_stage" IN ('pre_1k', '1k_10k', '10k_plus')),
	CONSTRAINT "account_profile_followers_chk" CHECK("account_profile"."follower_count" >= 0),
	CONSTRAINT "account_profile_verified_followers_chk" CHECK("account_profile"."verified_follower_count" >= 0),
	CONSTRAINT "account_profile_credit_budget_chk" CHECK("account_profile"."daily_credit_budget" >= 0)
);
--> statement-breakpoint
CREATE TABLE `audience_crm` (
	`id` text PRIMARY KEY NOT NULL,
	`handle` text NOT NULL,
	`display_name` text,
	`is_mutual` integer DEFAULT false NOT NULL,
	`is_daily_reply_target` integer DEFAULT false NOT NULL,
	`topic_pillar_id` text,
	`interactions_count` integer DEFAULT 0 NOT NULL,
	`last_interaction_at` text,
	`last_zero_pitch_dm_at` text,
	`building_what_notes` text DEFAULT '' NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`topic_pillar_id`) REFERENCES `topic_pillars`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "audience_crm_interactions_chk" CHECK("audience_crm"."interactions_count" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `audience_crm_handle_uidx` ON `audience_crm` (`handle`);--> statement-breakpoint
CREATE INDEX `audience_crm_interactions_idx` ON `audience_crm` (`interactions_count`);--> statement-breakpoint
CREATE TABLE `daily_sprints` (
	`id` text PRIMARY KEY NOT NULL,
	`sprint_date` text NOT NULL,
	`block1_completed` integer DEFAULT false NOT NULL,
	`block2_completed` integer DEFAULT false NOT NULL,
	`block3_completed` integer DEFAULT false NOT NULL,
	`slots_json` text NOT NULL,
	`followers_snapshot` integer,
	`best_post_id` text,
	`one_strange_thing` text,
	`tomorrow_three_lines_json` text DEFAULT '[]' NOT NULL,
	`offline_anchor_completed` integer DEFAULT false NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`best_post_id`) REFERENCES `posts`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `daily_sprints_date_uidx` ON `daily_sprints` (`sprint_date`);--> statement-breakpoint
CREATE TABLE `experiments` (
	`id` text PRIMARY KEY NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`repair_row_key` text NOT NULL,
	`hypothesis` text NOT NULL,
	`variable_changed` text NOT NULL,
	`locked_shape` text,
	`topic_tests_json` text DEFAULT '[]' NOT NULL,
	`post_ids_json` text DEFAULT '[]' NOT NULL,
	`posts_counted` integer DEFAULT 0 NOT NULL,
	`target_posts` integer DEFAULT 10 NOT NULL,
	`before_median` real,
	`after_median` real,
	`started_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`completed_at` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	CONSTRAINT "experiments_status_chk" CHECK("experiments"."status" IN ('active', 'completed', 'aborted')),
	CONSTRAINT "experiments_repair_row_key_chk" CHECK("experiments"."repair_row_key" IN ('under_200_views', 'views_fine_no_follows', 'saved_low_views', 'likes_no_replies', 'same_ten_people', 'one_hit_then_nothing', 'sudden_drop_near_zero', 'hate_opening_app', 'stall_diagnosis')),
	CONSTRAINT "experiments_locked_shape_chk" CHECK("experiments"."locked_shape" IS NULL OR "experiments"."locked_shape" IN ('list', 'two_answer_question', 'before_after', 'photo_one_line', 'ranking', 'tiny_story_dialogue', 'table', 'wrong_instruction', 'price_breakdown', 'letter_to_someone', 'quadrant_chart', 'other')),
	CONSTRAINT "experiments_posts_counted_chk" CHECK("experiments"."posts_counted" >= 0 AND "experiments"."posts_counted" <= "experiments"."target_posts"),
	CONSTRAINT "experiments_target_posts_chk" CHECK("experiments"."target_posts" >= 1)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `experiments_single_active_uidx` ON `experiments` (`status`) WHERE "experiments"."status" = 'active';--> statement-breakpoint
CREATE TABLE `health_audits` (
	`id` text PRIMARY KEY NOT NULL,
	`audit_date` text NOT NULL,
	`plan_tier` text DEFAULT 'free' NOT NULL,
	`has_labels_or_notices` integer DEFAULT false NOT NULL,
	`median_views_per_post` real DEFAULT 0 NOT NULL,
	`engagement_rate_pct` real DEFAULT 0 NOT NULL,
	`non_follower_replies_present` integer DEFAULT false NOT NULL,
	`profile_visits_weekly` integer DEFAULT 0 NOT NULL,
	`profile_visits_growing` integer DEFAULT false NOT NULL,
	`new_followers_weekly` integer DEFAULT 0 NOT NULL,
	`followers_rising_weekly` integer DEFAULT false NOT NULL,
	`first_failing_step` text DEFAULT 'status' NOT NULL,
	`shadowban_steps_json` text NOT NULL,
	`creator_studio_json` text NOT NULL,
	`notes` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	CONSTRAINT "health_audits_plan_tier_chk" CHECK("health_audits"."plan_tier" IN ('free', 'premium', 'premium_plus')),
	CONSTRAINT "health_audits_first_failing_step_chk" CHECK("health_audits"."first_failing_step" IN ('status', 'reach', 'engagement', 'profile_visits', 'follows', 'healthy'))
);
--> statement-breakpoint
CREATE INDEX `health_audits_date_idx` ON `health_audits` (`audit_date`);--> statement-breakpoint
CREATE TABLE `hook_candidates` (
	`id` text PRIMARY KEY NOT NULL,
	`post_id` text NOT NULL,
	`slot` integer NOT NULL,
	`text` text NOT NULL,
	`archetype` text,
	`selected` integer DEFAULT false NOT NULL,
	`red_team_notes` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`post_id`) REFERENCES `posts`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "hook_candidates_slot_chk" CHECK("hook_candidates"."slot" BETWEEN 1 AND 5),
	CONSTRAINT "hook_candidates_archetype_chk" CHECK("hook_candidates"."archetype" IS NULL OR "hook_candidates"."archetype" IN ('uncomfortable_number', 'confession', 'mirror_question', 'unfair_ranking', 'wrong_instruction', 'serious_silly_voice', 'little_scene', 'ready_made_result'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `hook_candidates_post_slot_uidx` ON `hook_candidates` (`post_id`,`slot`);--> statement-breakpoint
CREATE UNIQUE INDEX `hook_candidates_post_selected_uidx` ON `hook_candidates` (`post_id`) WHERE "hook_candidates"."selected" = 1;--> statement-breakpoint
CREATE TABLE `interview_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`source_language` text DEFAULT 'en' NOT NULL,
	`starter_question_index` integer,
	`turns_json` text DEFAULT '[]' NOT NULL,
	`status` text DEFAULT 'in_progress' NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	CONSTRAINT "interview_sessions_status_chk" CHECK("interview_sessions"."status" IN ('in_progress', 'completed')),
	CONSTRAINT "interview_sessions_starter_q_chk" CHECK("interview_sessions"."starter_question_index" IS NULL OR "interview_sessions"."starter_question_index" BETWEEN 1 AND 10)
);
--> statement-breakpoint
CREATE TABLE `intro_versions` (
	`id` text PRIMARY KEY NOT NULL,
	`version_number` integer NOT NULL,
	`line1_number` text NOT NULL,
	`line2_role` text NOT NULL,
	`line3_splinter` text NOT NULL,
	`line4_who` text NOT NULL,
	`duration_sec` integer DEFAULT 0 NOT NULL,
	`x_post_id` text,
	`views` integer DEFAULT 0 NOT NULL,
	`replies` integer DEFAULT 0 NOT NULL,
	`bookmarks` integer DEFAULT 0 NOT NULL,
	`follows_gained` integer DEFAULT 0 NOT NULL,
	`is_pinned` integer DEFAULT false NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	CONSTRAINT "intro_versions_version_chk" CHECK("intro_versions"."version_number" >= 1),
	CONSTRAINT "intro_versions_duration_chk" CHECK("intro_versions"."duration_sec" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `intro_versions_version_uidx` ON `intro_versions` (`version_number`);--> statement-breakpoint
CREATE UNIQUE INDEX `intro_versions_pinned_uidx` ON `intro_versions` (`is_pinned`) WHERE "intro_versions"."is_pinned" = 1;--> statement-breakpoint
CREATE TABLE `off_platform_conversions` (
	`id` text PRIMARY KEY NOT NULL,
	`source_post_id` text,
	`destination_url` text NOT NULL,
	`utm_campaign` text,
	`clicks` integer DEFAULT 0 NOT NULL,
	`signups` integer DEFAULT 0 NOT NULL,
	`revenue_usd` real DEFAULT 0 NOT NULL,
	`notes` text,
	`recorded_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`source_post_id`) REFERENCES `posts`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "off_platform_conversions_clicks_chk" CHECK("off_platform_conversions"."clicks" >= 0),
	CONSTRAINT "off_platform_conversions_signups_chk" CHECK("off_platform_conversions"."signups" >= 0)
);
--> statement-breakpoint
CREATE INDEX `off_platform_conversions_post_idx` ON `off_platform_conversions` (`source_post_id`);--> statement-breakpoint
CREATE INDEX `off_platform_conversions_recorded_idx` ON `off_platform_conversions` (`recorded_at`);--> statement-breakpoint
CREATE TABLE `posts` (
	`id` text PRIMARY KEY NOT NULL,
	`status` text DEFAULT 'scratch_24h' NOT NULL,
	`kind` text DEFAULT 'original' NOT NULL,
	`shape` text,
	`topic_pillar_id` text,
	`story_id` text,
	`hook_archetype` text,
	`starter_id` text,
	`parent_post_id` text,
	`series_name` text,
	`series_part` integer,
	`v2_bridge_reply_id` text,
	`raw_draft` text DEFAULT '' NOT NULL,
	`body` text DEFAULT '' NOT NULL,
	`seeded_first_comment` text,
	`split_link_reply` text,
	`deliberate_omission` text,
	`sendability_who` text,
	`sendability_why` text,
	`five_checks_json` text,
	`gate_passed` integer DEFAULT false NOT NULL,
	`read_aloud_confirmed` integer DEFAULT false NOT NULL,
	`sf_grade` text,
	`numeric_qa_verified` integer DEFAULT false NOT NULL,
	`sequence_number` integer,
	`batch_number` integer,
	`scratch_expires_at` text,
	`scheduled_for` text,
	`published_at` text,
	`ttl_expires_at` text,
	`audition_ends_at` text,
	`x_post_id` text,
	`quoted_x_post_id` text,
	`views` integer DEFAULT 0 NOT NULL,
	`follower_impressions` integer DEFAULT 0 NOT NULL,
	`non_follower_impressions` integer DEFAULT 0 NOT NULL,
	`qualified_impressions` integer DEFAULT 0 NOT NULL,
	`profile_visits` integer DEFAULT 0 NOT NULL,
	`copy_links` integer DEFAULT 0 NOT NULL,
	`likes` integer DEFAULT 0 NOT NULL,
	`replies` integer DEFAULT 0 NOT NULL,
	`reposts` integer DEFAULT 0 NOT NULL,
	`quotes` integer DEFAULT 0 NOT NULL,
	`bookmarks` integer DEFAULT 0 NOT NULL,
	`follows_attributed` integer DEFAULT 0 NOT NULL,
	`is_resurrection_candidate` integer DEFAULT false NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`topic_pillar_id`) REFERENCES `topic_pillars`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`story_id`) REFERENCES `story_bank`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`parent_post_id`) REFERENCES `posts`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "posts_status_chk" CHECK("posts"."status" IN ('scratch_24h', 'spaced_queue', 'published', 'archived')),
	CONSTRAINT "posts_kind_chk" CHECK("posts"."kind" IN ('original', 'quote', 'v2', 'self_quote', 'intro', 'lets_connect')),
	CONSTRAINT "posts_shape_chk" CHECK("posts"."shape" IS NULL OR "posts"."shape" IN ('list', 'two_answer_question', 'before_after', 'photo_one_line', 'ranking', 'tiny_story_dialogue', 'table', 'wrong_instruction', 'price_breakdown', 'letter_to_someone', 'quadrant_chart', 'other')),
	CONSTRAINT "posts_hook_archetype_chk" CHECK("posts"."hook_archetype" IS NULL OR "posts"."hook_archetype" IN ('uncomfortable_number', 'confession', 'mirror_question', 'unfair_ranking', 'wrong_instruction', 'serious_silly_voice', 'little_scene', 'ready_made_result')),
	CONSTRAINT "posts_sf_grade_chk" CHECK("posts"."sf_grade" IS NULL OR "posts"."sf_grade" IN ('S', 'F')),
	CONSTRAINT "posts_spaced_queue_gate_chk" CHECK("posts"."status" != 'spaced_queue' OR "posts"."gate_passed" = 1),
	CONSTRAINT "posts_quote_no_audition_chk" CHECK("posts"."kind" NOT IN ('quote', 'self_quote') OR "posts"."audition_ends_at" IS NULL),
	CONSTRAINT "posts_batch_number_chk" CHECK("posts"."batch_number" IS NULL OR "posts"."batch_number" >= 1)
);
--> statement-breakpoint
CREATE INDEX `posts_status_idx` ON `posts` (`status`);--> statement-breakpoint
CREATE INDEX `posts_batch_number_idx` ON `posts` (`batch_number`);--> statement-breakpoint
CREATE INDEX `posts_published_at_idx` ON `posts` (`published_at`);--> statement-breakpoint
CREATE INDEX `posts_parent_post_idx` ON `posts` (`parent_post_id`);--> statement-breakpoint
CREATE INDEX `posts_topic_pillar_idx` ON `posts` (`topic_pillar_id`);--> statement-breakpoint
CREATE INDEX `posts_resurrection_idx` ON `posts` (`is_resurrection_candidate`);--> statement-breakpoint
CREATE UNIQUE INDEX `posts_x_post_id_uidx` ON `posts` (`x_post_id`) WHERE "posts"."x_post_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `posts_sequence_number_uidx` ON `posts` (`sequence_number`) WHERE "posts"."sequence_number" IS NOT NULL;--> statement-breakpoint
CREATE TABLE `quest_progress` (
	`day_number` integer PRIMARY KEY NOT NULL,
	`phase` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`completed_at` text,
	`notes` text,
	`evidence_post_id` text,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`evidence_post_id`) REFERENCES `posts`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "quest_progress_day_chk" CHECK("quest_progress"."day_number" BETWEEN 1 AND 30),
	CONSTRAINT "quest_progress_phase_chk" CHECK("quest_progress"."phase" IN ('get_a_face', 'make_noise', 'find_the_shape', 'ride_it')),
	CONSTRAINT "quest_progress_status_chk" CHECK("quest_progress"."status" IN ('pending', 'in_progress', 'completed', 'skipped'))
);
--> statement-breakpoint
CREATE TABLE `reply_log` (
	`id` text PRIMARY KEY NOT NULL,
	`reply_date` text NOT NULL,
	`target_handle` text NOT NULL,
	`target_x_post_id` text,
	`target_post_url` text,
	`reply_body` text NOT NULL,
	`scaffold_used` text,
	`is_mutual` integer DEFAULT false NOT NULL,
	`is_stranger_room` integer DEFAULT false NOT NULL,
	`is_moving_train` integer DEFAULT false NOT NULL,
	`critic_triage_bucket` text,
	`source_post_id` text,
	`dwell_seconds` integer,
	`replied_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`source_post_id`) REFERENCES `posts`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "reply_log_scaffold_chk" CHECK("reply_log"."scaffold_used" IS NULL OR "reply_log"."scaffold_used" IN ('number', 'exception', 'question', 'context_joke', 'one_line_story')),
	CONSTRAINT "reply_log_critic_bucket_chk" CHECK("reply_log"."critic_triage_bucket" IS NULL OR "reply_log"."critic_triage_bucket" IN ('funny', 'precise', 'mute')),
	CONSTRAINT "reply_log_dwell_chk" CHECK("reply_log"."dwell_seconds" IS NULL OR "reply_log"."dwell_seconds" >= 0)
);
--> statement-breakpoint
CREATE INDEX `reply_log_date_idx` ON `reply_log` (`reply_date`,`replied_at`);--> statement-breakpoint
CREATE INDEX `reply_log_target_handle_idx` ON `reply_log` (`target_handle`);--> statement-breakpoint
CREATE TABLE `story_bank` (
	`id` text PRIMARY KEY NOT NULL,
	`interview_session_id` text,
	`topic_pillar_id` text,
	`title` text NOT NULL,
	`raw_note` text NOT NULL,
	`sharp_detail` text NOT NULL,
	`only_i_know_fact` text NOT NULL,
	`used_count` integer DEFAULT 0 NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`interview_session_id`) REFERENCES `interview_sessions`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`topic_pillar_id`) REFERENCES `topic_pillars`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "story_bank_used_count_chk" CHECK("story_bank"."used_count" >= 0)
);
--> statement-breakpoint
CREATE INDEX `story_bank_topic_pillar_idx` ON `story_bank` (`topic_pillar_id`);--> statement-breakpoint
CREATE INDEX `story_bank_session_idx` ON `story_bank` (`interview_session_id`);--> statement-breakpoint
CREATE TABLE `topic_pillars` (
	`id` text PRIMARY KEY NOT NULL,
	`slot` integer NOT NULL,
	`label` text NOT NULL,
	`category` text DEFAULT 'custom' NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	CONSTRAINT "topic_pillars_slot_chk" CHECK("topic_pillars"."slot" BETWEEN 1 AND 3),
	CONSTRAINT "topic_pillars_category_chk" CHECK("topic_pillars"."category" IN ('money', 'love', 'arguing', 'custom'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `topic_pillars_active_slot_uidx` ON `topic_pillars` (`slot`) WHERE "topic_pillars"."is_active" = 1;--> statement-breakpoint
CREATE TABLE `v2_comment_mines` (
	`id` text PRIMARY KEY NOT NULL,
	`source_post_id` text NOT NULL,
	`v2_post_id` text,
	`cluster_type` text NOT NULL,
	`cluster_label` text NOT NULL,
	`comment_count` integer DEFAULT 1 NOT NULL,
	`sample_comments_json` text DEFAULT '[]' NOT NULL,
	`included_in_v2` integer DEFAULT false NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`source_post_id`) REFERENCES `posts`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`v2_post_id`) REFERENCES `posts`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "v2_comment_mines_cluster_type_chk" CHECK("v2_comment_mines"."cluster_type" IN ('you_forgot', 'this_is_wrong', 'best_story', 'question')),
	CONSTRAINT "v2_comment_mines_count_chk" CHECK("v2_comment_mines"."comment_count" >= 0)
);
--> statement-breakpoint
CREATE INDEX `v2_comment_mines_source_idx` ON `v2_comment_mines` (`source_post_id`);--> statement-breakpoint
CREATE INDEX `v2_comment_mines_v2_idx` ON `v2_comment_mines` (`v2_post_id`);--> statement-breakpoint
CREATE TABLE `visual_assets` (
	`id` text PRIMARY KEY NOT NULL,
	`post_id` text,
	`template_type` text NOT NULL,
	`title` text NOT NULL,
	`spec_json` text NOT NULL,
	`watermark_handle` text NOT NULL,
	`disclaimer_text` text DEFAULT '' NOT NULL,
	`width_px` integer DEFAULT 2000 NOT NULL,
	`height_px` integer DEFAULT 2000 NOT NULL,
	`rendered_png_path` text,
	`carousel_slide_order` integer DEFAULT 1 NOT NULL,
	`numeric_qa_verified` integer DEFAULT false NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`post_id`) REFERENCES `posts`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "visual_assets_template_chk" CHECK("visual_assets"."template_type" IN ('quadrant', 'unfair_ranking', 'before_after', 'price_breakdown', 'table')),
	CONSTRAINT "visual_assets_dimensions_chk" CHECK("visual_assets"."width_px" > 0 AND "visual_assets"."height_px" > 0),
	CONSTRAINT "visual_assets_slide_order_chk" CHECK("visual_assets"."carousel_slide_order" >= 1)
);
--> statement-breakpoint
CREATE INDEX `visual_assets_post_idx` ON `visual_assets` (`post_id`);--> statement-breakpoint
CREATE TABLE `x_api_ledger` (
	`id` text PRIMARY KEY NOT NULL,
	`ledger_date` text NOT NULL,
	`endpoint` text NOT NULL,
	`method` text DEFAULT 'GET' NOT NULL,
	`estimated_units` integer DEFAULT 1 NOT NULL,
	`cache_hit` integer DEFAULT false NOT NULL,
	`triggered_by` text NOT NULL,
	`status_code` integer,
	`timestamp` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	CONSTRAINT "x_api_ledger_units_chk" CHECK("x_api_ledger"."estimated_units" >= 0),
	CONSTRAINT "x_api_ledger_trigger_chk" CHECK("x_api_ledger"."triggered_by" IN ('manual_ui', 'cli', 'mcp'))
);
--> statement-breakpoint
CREATE INDEX `x_api_ledger_date_idx` ON `x_api_ledger` (`ledger_date`,`timestamp`);