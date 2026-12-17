CREATE TABLE `user_settings` (
	`user_id` text PRIMARY KEY NOT NULL,
	`mode` text DEFAULT 'system' NOT NULL,
	`theme` text DEFAULT 'nebula' NOT NULL,
	`palette` text DEFAULT 'classic' NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE `annotations` ADD `kind` text DEFAULT 'highlight' NOT NULL;