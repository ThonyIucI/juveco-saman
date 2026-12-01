ALTER TABLE `dwellings` ADD `address` text;--> statement-breakpoint
ALTER TABLE `dwellings` ADD `roof_material` text;--> statement-breakpoint
ALTER TABLE `dwellings` ADD `roof_material_other` text;--> statement-breakpoint
ALTER TABLE `dwellings` ADD `floor_material` text;--> statement-breakpoint
ALTER TABLE `dwellings` ADD `floor_material_other` text;--> statement-breakpoint
ALTER TABLE `dwellings` ADD `is_owned` integer;--> statement-breakpoint
ALTER TABLE `families` ADD `livelihoods` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `families` ADD `activity_type` text;--> statement-breakpoint
ALTER TABLE `user_profiles` ADD `personal_damage` text;--> statement-breakpoint
ALTER TABLE `user_profiles` ADD `gestation_months` integer;--> statement-breakpoint
ALTER TABLE `user_profiles` ADD `disability_type` text;--> statement-breakpoint
ALTER TABLE `user_profiles` ADD `chronic_illness` text;