-- CreateTable
CREATE TABLE `display_devices` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `mosque_id` BIGINT NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `token_hash` VARCHAR(191) NOT NULL,
    `last_seen_at` DATETIME(3) NULL,
    `revoked_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `display_devices_token_hash_key`(`token_hash`),
    INDEX `display_devices_mosque_id_idx`(`mosque_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `display_settings` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `mosque_id` BIGINT NOT NULL,
    `ticker_mode` ENUM('fund_summary', 'last_friday_infaq', 'custom') NOT NULL DEFAULT 'fund_summary',
    `ticker_custom_text` TEXT NULL,
    `show_expense_detail` BOOLEAN NOT NULL DEFAULT false,
    `refresh_seconds` INTEGER NOT NULL DEFAULT 60,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `display_settings_mosque_id_key`(`mosque_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `display_slides` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `mosque_id` BIGINT NOT NULL,
    `type` ENUM('media', 'friday_report', 'program_progress', 'fund_balances', 'qris', 'announcement') NOT NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `sort_order` INTEGER NOT NULL DEFAULT 0,
    `duration_seconds` INTEGER NOT NULL DEFAULT 15,
    `program_id` BIGINT NULL,
    `media_path` VARCHAR(191) NULL,
    `announcement_text` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `display_slides_mosque_id_idx`(`mosque_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `content_tickers` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `mosque_id` BIGINT NOT NULL,
    `category` ENUM('hadith', 'prayer', 'intention', 'announcement') NOT NULL,
    `arabic_text` TEXT NULL,
    `latin_text` TEXT NULL,
    `translation` TEXT NOT NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `sort_order` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `content_tickers_mosque_id_idx`(`mosque_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `display_devices` ADD CONSTRAINT `display_devices_mosque_id_fkey` FOREIGN KEY (`mosque_id`) REFERENCES `mosques`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `display_settings` ADD CONSTRAINT `display_settings_mosque_id_fkey` FOREIGN KEY (`mosque_id`) REFERENCES `mosques`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `display_slides` ADD CONSTRAINT `display_slides_mosque_id_fkey` FOREIGN KEY (`mosque_id`) REFERENCES `mosques`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `display_slides` ADD CONSTRAINT `display_slides_program_id_fkey` FOREIGN KEY (`program_id`) REFERENCES `programs`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `content_tickers` ADD CONSTRAINT `content_tickers_mosque_id_fkey` FOREIGN KEY (`mosque_id`) REFERENCES `mosques`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
