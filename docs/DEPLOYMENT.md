<!-- Managed by Foundation — identical in every full-stack project. -->
# النشر — Daftar

## Docker (التطوير)
```bash
cp .env.example .env
docker compose up -d                   # http://127.0.0.1:8004
docker compose --profile tools up -d   # + phpMyAdmin http://127.0.0.1:9004
docker compose logs -f app-004
docker compose exec app-004 composer test
docker compose down        # docker compose down -v يحذف القاعدة
```
الخدمات: `app-004` (PHP-FPM، يشغّل `composer install` ويبني قاعدة فارغة من `database/schema.sql` عند البدء)، `web-004` (nginx)، `mysql-004`، `node-004` (يبني الأصول مرة ثم يتوقف؛ للمراقبة: `docker compose run --rm node-004 node scripts/serve.mjs --no-server`)، و`phpmyadmin-004` عند الطلب فقط (`--profile tools`).

## استضافة PHP (الإنتاج)
```bash
composer install --no-dev -o     # أو داخل حاوية app-004
npm ci && npm run package        # ← release/daftar-<الوقت>.zip
```
ارفع الزيب وفكّه، ثم اتبع `DEPLOY.txt` الموجود داخله (فيه أيضاً `deploy/nginx.conf`).

**HTTPS** إلزامي للكوكيز الآمنة والتثبيت والعمل دون إنترنت.
