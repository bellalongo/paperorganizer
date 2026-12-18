ALTER TABLE `user_settings` ADD `tutorial_seen_at` integer;--> statement-breakpoint
-- Accounts that existed before the tour have already found their way around: don't show it to them.
INSERT INTO `user_settings` (`user_id`, `tutorial_seen_at`) SELECT `id`, unixepoch() FROM `user` WHERE true
ON CONFLICT(`user_id`) DO UPDATE SET `tutorial_seen_at` = unixepoch();
