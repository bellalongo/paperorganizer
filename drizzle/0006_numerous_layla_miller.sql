CREATE TABLE `author_profiles` (
	`author_id` integer PRIMARY KEY NOT NULL,
	`external_id` text,
	`display_name` text,
	`institutions` text DEFAULT '[]' NOT NULL,
	`topics` text DEFAULT '[]' NOT NULL,
	`works_count` integer,
	`cited_by` integer,
	`h_index` integer,
	`url` text,
	`confidence` text,
	`fetched_at` integer NOT NULL,
	FOREIGN KEY (`author_id`) REFERENCES `authors`(`id`) ON UPDATE no action ON DELETE cascade
);
