PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_visual_assets` (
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
	CONSTRAINT "visual_assets_template_chk" CHECK("__new_visual_assets"."template_type" IN ('quadrant', 'unfair_ranking', 'before_after', 'price_breakdown', 'table', 'field_guide_slide')),
	CONSTRAINT "visual_assets_dimensions_chk" CHECK("__new_visual_assets"."width_px" > 0 AND "__new_visual_assets"."height_px" > 0),
	CONSTRAINT "visual_assets_slide_order_chk" CHECK("__new_visual_assets"."carousel_slide_order" >= 1)
);
--> statement-breakpoint
INSERT INTO `__new_visual_assets`("id", "post_id", "template_type", "title", "spec_json", "watermark_handle", "disclaimer_text", "width_px", "height_px", "rendered_png_path", "carousel_slide_order", "numeric_qa_verified", "created_at", "updated_at") SELECT "id", "post_id", "template_type", "title", "spec_json", "watermark_handle", "disclaimer_text", "width_px", "height_px", "rendered_png_path", "carousel_slide_order", "numeric_qa_verified", "created_at", "updated_at" FROM `visual_assets`;--> statement-breakpoint
DROP TABLE `visual_assets`;--> statement-breakpoint
ALTER TABLE `__new_visual_assets` RENAME TO `visual_assets`;--> statement-breakpoint
CREATE INDEX `visual_assets_post_idx` ON `visual_assets` (`post_id`);--> statement-breakpoint
PRAGMA foreign_keys=ON;