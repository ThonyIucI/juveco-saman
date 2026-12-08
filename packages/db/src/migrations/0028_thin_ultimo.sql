ALTER TABLE `dwellings` ADD `has_electricity` integer DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE `dwellings` ADD `water_source` text;--> statement-breakpoint
ALTER TABLE `dwellings` ADD `water_source_other` text;