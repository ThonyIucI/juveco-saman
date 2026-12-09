ALTER TABLE `activity_incomes` ADD `delivered_by_id` text REFERENCES users(id);--> statement-breakpoint
ALTER TABLE `activity_incomes` ADD `item_count` integer;--> statement-breakpoint
ALTER TABLE `activity_incomes` ADD `yape_amount` real;--> statement-breakpoint
ALTER TABLE `activity_incomes` ADD `cash_amount` real;