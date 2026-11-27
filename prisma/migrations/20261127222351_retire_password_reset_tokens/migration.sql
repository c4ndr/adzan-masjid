-- DropForeignKey
ALTER TABLE `password_resets` DROP FOREIGN KEY `password_resets_user_id_fkey`;

-- DropTable
DROP TABLE `password_resets`;

