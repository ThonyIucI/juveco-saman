ALTER TABLE `activity_prizes` ADD `contribution_id` text REFERENCES contributions(id);--> statement-breakpoint
ALTER TABLE `activity_prizes` ADD `purchase_id` text REFERENCES purchases(id);--> statement-breakpoint
CREATE INDEX `activity_prizes_contributionId_idx` ON `activity_prizes` (`contribution_id`);--> statement-breakpoint
CREATE INDEX `activity_prizes_purchaseId_idx` ON `activity_prizes` (`purchase_id`);