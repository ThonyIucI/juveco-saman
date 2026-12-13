CREATE TABLE `census_events` (
	`id` text PRIMARY KEY NOT NULL,
	`submission_id` text,
	`dwelling_id` text,
	`type` text NOT NULL,
	`user_id` text,
	`note` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`submission_id`) REFERENCES `census_submissions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`dwelling_id`) REFERENCES `dwellings`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `census_events_submissionId_idx` ON `census_events` (`submission_id`);--> statement-breakpoint
CREATE INDEX `census_events_dwellingId_idx` ON `census_events` (`dwelling_id`);--> statement-breakpoint
ALTER TABLE `dwellings` ADD `registered_by` text REFERENCES users(id);