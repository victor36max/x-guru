PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_x_api_ledger` (
	`id` text PRIMARY KEY NOT NULL,
	`ledger_date` text NOT NULL,
	`endpoint` text NOT NULL,
	`method` text DEFAULT 'GET' NOT NULL,
	`estimated_units` integer DEFAULT 1 NOT NULL,
	`cache_hit` integer DEFAULT false NOT NULL,
	`triggered_by` text NOT NULL,
	`status_code` integer,
	`timestamp` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	CONSTRAINT "x_api_ledger_units_chk" CHECK("__new_x_api_ledger"."estimated_units" >= 0),
	CONSTRAINT "x_api_ledger_trigger_chk" CHECK("__new_x_api_ledger"."triggered_by" IN ('manual_ui', 'cli', 'agent', 'mcp'))
);
--> statement-breakpoint
INSERT INTO `__new_x_api_ledger`("id", "ledger_date", "endpoint", "method", "estimated_units", "cache_hit", "triggered_by", "status_code", "timestamp") SELECT "id", "ledger_date", "endpoint", "method", "estimated_units", "cache_hit", "triggered_by", "status_code", "timestamp" FROM `x_api_ledger`;--> statement-breakpoint
DROP TABLE `x_api_ledger`;--> statement-breakpoint
ALTER TABLE `__new_x_api_ledger` RENAME TO `x_api_ledger`;--> statement-breakpoint
CREATE INDEX `x_api_ledger_date_idx` ON `x_api_ledger` (`ledger_date`,`timestamp`);--> statement-breakpoint
PRAGMA foreign_keys=ON;
