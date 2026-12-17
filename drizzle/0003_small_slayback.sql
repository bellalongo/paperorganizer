CREATE TABLE `paper_insights` (
	`paper_id` text PRIMARY KEY NOT NULL,
	`has_html` integer NOT NULL,
	`figures` text DEFAULT '[]' NOT NULL,
	`summary` text,
	`keywords` text,
	`methods` text,
	`model` text,
	`ai_error` text,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	FOREIGN KEY (`paper_id`) REFERENCES `papers`(`id`) ON UPDATE no action ON DELETE cascade
);
