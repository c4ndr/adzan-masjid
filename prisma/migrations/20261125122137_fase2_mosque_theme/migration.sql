-- AlterTable
ALTER TABLE `mosques` ADD COLUMN `calc_method` INTEGER NOT NULL DEFAULT 20,
    ADD COLUMN `iqomah_delays` JSON NULL,
    ADD COLUMN `latitude` DOUBLE NULL,
    ADD COLUMN `longitude` DOUBLE NULL;

-- CreateTable
CREATE TABLE `display_themes` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `mosque_id` BIGINT NOT NULL,
    `background_type` VARCHAR(191) NOT NULL DEFAULT 'color',
    `background_color` VARCHAR(191) NOT NULL DEFAULT '#0f172a',
    `background_images` JSON NULL,
    `background_slideshow_interval_sec` INTEGER NOT NULL DEFAULT 15,
    `clock_style` VARCHAR(191) NOT NULL DEFAULT 'digital',
    `accent_color` VARCHAR(191) NOT NULL DEFAULT '#22c55e',
    `theme_id` VARCHAR(191) NOT NULL DEFAULT 'custom',
    `layout_style` VARCHAR(191) NOT NULL DEFAULT 'classic',
    `adzan_default_sound_url` VARCHAR(191) NULL,
    `adzan_sound_by_prayer` JSON NULL,
    `iqomah_beep_url` VARCHAR(191) NULL,
    `qris_enabled` BOOLEAN NOT NULL DEFAULT false,
    `qris_label` VARCHAR(191) NOT NULL DEFAULT 'Scan untuk Donasi',
    `silent_notice_duration_sec` INTEGER NOT NULL DEFAULT 90,
    `silent_notice_title` VARCHAR(191) NOT NULL DEFAULT 'Harap Tenang',
    `silent_notice_message` VARCHAR(500) NOT NULL DEFAULT 'Sholat akan segera dimulai. Mohon nonaktifkan atau silent HP Anda.',
    `kepengurusan_enabled` BOOLEAN NOT NULL DEFAULT true,
    `kepengurusan_display_mode` VARCHAR(191) NOT NULL DEFAULT 'slideshow',
    `kajian_enabled` BOOLEAN NOT NULL DEFAULT true,
    `kajian_display_mode` VARCHAR(191) NOT NULL DEFAULT 'slideshow',
    `font_scale` DOUBLE NOT NULL DEFAULT 1,
    `prayer_times_scale` DOUBLE NOT NULL DEFAULT 1,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `display_themes_mosque_id_key`(`mosque_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `display_themes` ADD CONSTRAINT `display_themes_mosque_id_fkey` FOREIGN KEY (`mosque_id`) REFERENCES `mosques`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
