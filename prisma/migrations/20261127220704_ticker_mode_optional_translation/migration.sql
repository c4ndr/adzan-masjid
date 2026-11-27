-- content_tickers.translation: wajib -> opsional (validasi "minimal salah satu" di API)
ALTER TABLE `content_tickers` MODIFY `translation` TEXT NULL;

-- display_themes.ticker_info_enabled (boolean) -> ticker_info_mode (string), data lama dijaga:
-- true -> 'all', false -> 'none'.
ALTER TABLE `display_themes` ADD COLUMN `ticker_info_mode` VARCHAR(191) NOT NULL DEFAULT 'all';
UPDATE `display_themes` SET `ticker_info_mode` = CASE WHEN `ticker_info_enabled` THEN 'all' ELSE 'none' END;
ALTER TABLE `display_themes` DROP COLUMN `ticker_info_enabled`;
