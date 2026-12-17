PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_user_settings` (
	`user_id` text PRIMARY KEY NOT NULL,
	`mode` text DEFAULT 'system' NOT NULL,
	`theme` text DEFAULT 'twilight' NOT NULL,
	`palette` text DEFAULT 'classic' NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `__new_user_settings`("user_id", "mode", "theme", "palette", "created_at", "updated_at") SELECT "user_id", "mode", CASE "theme" WHEN 'nebula' THEN 'twilight' WHEN 'ocean' THEN 'daylight' WHEN 'aurora' THEN 'morning' WHEN 'sunset' THEN 'sunset' WHEN 'graphite' THEN 'midnight' ELSE 'twilight' END, "palette", "created_at", "updated_at" FROM `user_settings`;--> statement-breakpoint
DROP TABLE `user_settings`;--> statement-breakpoint
ALTER TABLE `__new_user_settings` RENAME TO `user_settings`;--> statement-breakpoint
PRAGMA foreign_keys=ON;