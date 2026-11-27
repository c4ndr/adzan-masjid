-- AlterTable
ALTER TABLE `display_themes` ADD COLUMN `committee_display_style` VARCHAR(191) NOT NULL DEFAULT 'table';

-- AlterTable
ALTER TABLE `mosque_committee` ADD COLUMN `level` INTEGER NOT NULL DEFAULT 0;

