ALTER TABLE `saved_terms` ADD `expansion` text;--> statement-breakpoint
ALTER TABLE `saved_terms` ADD `source` text;--> statement-breakpoint
ALTER TABLE `saved_terms` ADD `context` text;--> statement-breakpoint
-- Earlier versions stored the whole paper sentence as the definition: keep it as context instead,
-- unless you had edited it.
UPDATE `saved_terms` SET `context` = `definition`, `definition` = NULL WHERE `updated_at` = `created_at`;
--> statement-breakpoint
UPDATE `saved_terms` SET `source` = 'you' WHERE `definition` IS NOT NULL;
