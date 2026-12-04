#!/usr/bin/env bash
# يقارن بنية القاعدة الحية (أعمدة، فهارس، مفاتيح أجنبية) بما في docker/mysql/init.sql.
# الاستعمال من مجلد المشروع على الخادم:  sudo bash deploy/check-schema.sh [اسم-القاعدة] [مسار-init.sql]
# يحتاج عميل mysql على الجهاز الذي يشغّله وصلاحية إنشاء قواعد. لتغيير طريقة الاتصال عرّف MYSQL:
#   MYSQL="mysql -h 10.0.0.5 -u admin -p" bash deploy/check-schema.sh daftar          # خادم بعيد
#   MYSQL="docker compose exec -T mysql-004 mysql -uroot -pROOT_PASS" bash deploy/check-schema.sh studio_planner   # Docker
# يُنشئ قاعدة مرجعية مؤقتة باسم <القاعدة>_ref ويحذفها عند الانتهاء. لا يلمس القاعدة الحية.
set -euo pipefail
MYSQL="${MYSQL:-mysql}"
if ! command -v "${MYSQL%% *}" >/dev/null 2>&1; then
  echo "✘ الأمر '${MYSQL%% *}' غير موجود على هذا الجهاز. شغّل السكربت على الخادم (sudo)، أو عرّف MYSQL كما في أعلى الملف." >&2
  exit 2
fi
LIVE="${1:-daftar}"; REF="${LIVE}_ref"; INIT="${2:-docker/mysql/init.sql}"
trap '$MYSQL -e "DROP DATABASE IF EXISTS \`$REF\`"' EXIT

$MYSQL -e "DROP DATABASE IF EXISTS \`$REF\`; CREATE DATABASE \`$REF\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
grep -viE '^(CREATE DATABASE|USE) ' "$INIT" | $MYSQL "$REF"

dump() { $MYSQL -N -e "
  SELECT 'COL', table_name, column_name, column_type, is_nullable, IFNULL(column_default,'NULL')
    FROM information_schema.columns WHERE table_schema='$1'
  UNION ALL
  SELECT 'IDX', table_name, index_name, GROUP_CONCAT(column_name ORDER BY seq_in_index), non_unique, ''
    FROM information_schema.statistics WHERE table_schema='$1' GROUP BY table_name, index_name, non_unique
  UNION ALL
  SELECT 'FK', table_name, constraint_name, referenced_table_name, '', ''
    FROM information_schema.key_column_usage WHERE table_schema='$1' AND referenced_table_name IS NOT NULL
  ORDER BY 1,2,3"; }

if diff <(dump "$REF") <(dump "$LIVE"); then
  echo "✔ البنية متطابقة"
else
  echo "✘ فروقات: السطر بعلامة < متوقع من init.sql وغير موجود، و> موجود في القاعدة وغير متوقع"
  exit 1
fi
