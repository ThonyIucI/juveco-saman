CREATE TABLE `census_submissions` (
	`id` text PRIMARY KEY NOT NULL,
	`status` text DEFAULT 'PENDING' NOT NULL,
	`neighborhood_id` text NOT NULL,
	`payload` text NOT NULL,
	`head_name` text NOT NULL,
	`member_count` integer NOT NULL,
	`submitter_name` text NOT NULL,
	`submitter_country_prefix` text,
	`submitter_phone` text,
	`submitted_by` text,
	`ip_hash` text,
	`reviewed_by` text,
	`reviewed_at` integer,
	`reject_reason` text,
	`dwelling_id` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`neighborhood_id`) REFERENCES `neighborhoods`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`submitted_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`dwelling_id`) REFERENCES `dwellings`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `census_submissions_status_idx` ON `census_submissions` (`status`);--> statement-breakpoint
CREATE INDEX `census_submissions_ipHash_createdAt_idx` ON `census_submissions` (`ip_hash`,`created_at`);--> statement-breakpoint
CREATE INDEX `census_submissions_submitter_phone_idx` ON `census_submissions` (`submitter_country_prefix`,`submitter_phone`);