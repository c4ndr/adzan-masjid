-- CreateTable
CREATE TABLE `cctv_cameras` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `mosque_id` BIGINT NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `stream_key` VARCHAR(191) NOT NULL,
    `rtsp_url_encrypted` TEXT NOT NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `include_in_slide_rotation` BOOLEAN NOT NULL DEFAULT false,
    `duration_seconds` INTEGER NOT NULL DEFAULT 20,
    `sort_order` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `cctv_cameras_stream_key_key`(`stream_key`),
    INDEX `cctv_cameras_mosque_id_idx`(`mosque_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `cctv_cameras` ADD CONSTRAINT `cctv_cameras_mosque_id_fkey` FOREIGN KEY (`mosque_id`) REFERENCES `mosques`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
