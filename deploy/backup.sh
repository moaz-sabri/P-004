#!/usr/bin/env bash
# نسخة احتياطية يومية لقاعدة Daftar، تحتفظ بآخر 14 يوماً.
# التثبيت (مرة واحدة):  sudo install -m 755 deploy/backup.sh /usr/local/bin/daftar-backup.sh
# يعمل كـ root عبر cron فيتصل بـ MySQL بدون كلمة مرور (auth_socket). غيّر DB_NAME إن اختلف اسم القاعدة.
set -euo pipefail

DB_NAME="${DB_NAME:-daftar}"
OUT_DIR="${OUT_DIR:-/var/backups/daftar}"

mkdir -p "$OUT_DIR"
umask 077
mysqldump --single-transaction --routines "$DB_NAME" | gzip > "$OUT_DIR/daftar-$(date +%F).sql.gz"
find "$OUT_DIR" -name 'daftar-*.sql.gz' -mtime +14 -delete
