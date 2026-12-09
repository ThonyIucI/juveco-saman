CREATE TABLE `articles` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`category` text NOT NULL,
	`unit` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `articles_name_uidx` ON `articles` (lower("name"));--> statement-breakpoint
CREATE TABLE `contribution_lines` (
	`id` text PRIMARY KEY NOT NULL,
	`contribution_id` text NOT NULL,
	`article_id` text,
	`quantity` real NOT NULL,
	`method` text,
	`received_on` text NOT NULL,
	`received_by_id` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`contribution_id`) REFERENCES `contributions`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`article_id`) REFERENCES `articles`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`received_by_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `contribution_lines_contributionId_idx` ON `contribution_lines` (`contribution_id`);--> statement-breakpoint
CREATE INDEX `contribution_lines_articleId_idx` ON `contribution_lines` (`article_id`);--> statement-breakpoint
CREATE INDEX `contribution_lines_receivedById_idx` ON `contribution_lines` (`received_by_id`);--> statement-breakpoint
CREATE TABLE `contributions` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`activity_id` text,
	`user_id` text NOT NULL,
	`organization_id` text,
	`has_letter` integer NOT NULL,
	`status` text NOT NULL,
	`follower_id` text,
	`note` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`activity_id`) REFERENCES `activities`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`follower_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `contributions_projectId_idx` ON `contributions` (`project_id`);--> statement-breakpoint
CREATE INDEX `contributions_activityId_idx` ON `contributions` (`activity_id`);--> statement-breakpoint
CREATE INDEX `contributions_userId_idx` ON `contributions` (`user_id`);--> statement-breakpoint
CREATE INDEX `contributions_organizationId_idx` ON `contributions` (`organization_id`);--> statement-breakpoint
CREATE TABLE `organizations` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_user_id` text NOT NULL,
	`type` text NOT NULL,
	`name` text NOT NULL,
	`note` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`owner_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `organizations_ownerUserId_idx` ON `organizations` (`owner_user_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `organizations_ownerUserId_name_uidx` ON `organizations` (`owner_user_id`,lower("name"));