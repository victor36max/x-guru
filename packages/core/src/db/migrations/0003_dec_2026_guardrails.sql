ALTER TABLE `account_profile` ADD `following_count` integer DEFAULT 0 NOT NULL CHECK(`following_count` >= 0);--> statement-breakpoint
ALTER TABLE `posts` ADD `retry_count` integer DEFAULT 0 NOT NULL CHECK(`retry_count` BETWEEN 0 AND 3);--> statement-breakpoint
ALTER TABLE `posts` ADD `next_retry_at` text;
