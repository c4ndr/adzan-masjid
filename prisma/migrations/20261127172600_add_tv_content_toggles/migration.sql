-- AlterTable
ALTER TABLE `display_themes` ADD COLUMN `friday_banner_enabled` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `hadits_fullscreen_enabled` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `phbi_enabled` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `silent_notice_enabled` BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN `ticker_info_enabled` BOOLEAN NOT NULL DEFAULT true;

