PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_account_profile` (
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
	`x_api_enabled` integer DEFAULT true NOT NULL,
	`last_x_sync_at` text,
	`daily_credit_budget` integer DEFAULT 20 NOT NULL,
	`byok_llm_config_json` text,
	`availability_windows_json` text DEFAULT '[]' NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	CONSTRAINT "account_profile_plan_tier_chk" CHECK("__new_account_profile"."plan_tier" IN ('free', 'premium', 'premium_plus')),
	CONSTRAINT "account_profile_stage_chk" CHECK("__new_account_profile"."current_stage" IN ('pre_1k', '1k_10k', '10k_plus')),
	CONSTRAINT "account_profile_followers_chk" CHECK("__new_account_profile"."follower_count" >= 0),
	CONSTRAINT "account_profile_verified_followers_chk" CHECK("__new_account_profile"."verified_follower_count" >= 0),
	CONSTRAINT "account_profile_credit_budget_chk" CHECK("__new_account_profile"."daily_credit_budget" >= 0)
);
--> statement-breakpoint
INSERT INTO `__new_account_profile`("id", "handle", "plan_tier", "follower_count", "verified_follower_count", "bio", "avatar_path", "pinned_post_id", "offline_anchor", "current_stage", "x_api_enabled", "daily_credit_budget", "byok_llm_config_json", "availability_windows_json", "created_at", "updated_at") SELECT "id", "handle", "plan_tier", "follower_count", "verified_follower_count", "bio", "avatar_path", "pinned_post_id", "offline_anchor", "current_stage", "x_api_enabled", "daily_credit_budget", "byok_llm_config_json", "availability_windows_json", "created_at", "updated_at" FROM `account_profile`;--> statement-breakpoint
DROP TABLE `account_profile`;--> statement-breakpoint
ALTER TABLE `__new_account_profile` RENAME TO `account_profile`;--> statement-breakpoint
PRAGMA foreign_keys=ON;