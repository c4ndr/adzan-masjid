-- CreateTable
CREATE TABLE `duty_schedules` (
    `id` BIGINT NOT NULL AUTO_INCREMENT,
    `mosque_id` BIGINT NOT NULL,
    `type` ENUM('friday_khatib', 'imam', 'muadzin', 'study') NOT NULL,
    `date` DATE NOT NULL,
    `time` VARCHAR(191) NULL,
    `person_name` VARCHAR(191) NOT NULL,
    `title` VARCHAR(191) NULL,
    `notes` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `duty_schedules_mosque_id_date_idx`(`mosque_id`, `date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `duty_schedules` ADD CONSTRAINT `duty_schedules_mosque_id_fkey` FOREIGN KEY (`mosque_id`) REFERENCES `mosques`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
