#!/bin/bash
# BR 8.14 PRD Tahap 8: backup harian database MySQL "adzan_masjid", disimpan 14 hari.
# Kredensial dibaca dari ~/adzan-masjid-backups/.my.cnf (bukan argumen -p di command line,
# supaya password tidak kelihatan di `ps`/riwayat shell) — format sama seperti
# ~/backups/.my.cnf yang sudah dipakai buat backup database "zashago".
set -euo pipefail

BACKUP_DIR="/home/candra/adzan-masjid-backups/mysql"
MYCNF="/home/candra/adzan-masjid-backups/.my.cnf"
DATE=$(date +%Y-%m-%d_%H-%M)
FILE="$BACKUP_DIR/adzan_masjid_$DATE.sql.gz"

mkdir -p "$BACKUP_DIR"
mysqldump --defaults-extra-file="$MYCNF" --single-transaction adzan_masjid | gzip > "$FILE"
echo "Backup: $FILE ($(du -sh "$FILE" | cut -f1))"

# Simpan 14 hari (BR 8.14), bukan 7 hari seperti backup "zashago".
find "$BACKUP_DIR" -name "adzan_masjid_*.sql.gz" -mtime +14 -delete
