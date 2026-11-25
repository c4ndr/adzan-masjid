-- AlterTable
ALTER TABLE `display_slides` ADD COLUMN `end_time` VARCHAR(191) NULL,
    ADD COLUMN `label` VARCHAR(191) NULL,
    ADD COLUMN `schedule_enabled` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `start_time` VARCHAR(191) NULL;
