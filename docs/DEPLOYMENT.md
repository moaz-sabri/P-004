# النشر على الخادم

الطريقة الأساسية هنا **خادم بدون Docker**: Nginx + PHP-FPM + MySQL. طريقة Docker في آخر الملف.

للتطوير المحلي: [DEVELOPMENT.md](DEVELOPMENT.md).

## المتطلبات على الخادم
| المكوّن | الإصدار |
|---|---|
| PHP-FPM | 8.2 أو أحدث (CI على 8.4) |
| امتدادات PHP | `pdo_mysql` و `openssl` و `mbstring`، مع `allow_url_fopen=On` (لإرسال التذكيرات) |
| MySQL | 8.0 |
| Nginx | أي إصدار حديث |
| HTTPS | **إلزامي** للتثبيت كتطبيق وللتذكيرات |

Node.js **ليس** مطلوباً على الخادم: البناء يتم على جهازك.

## 1. هيكل المجلدات
```text
/var/www/daftar/
├── dist/                  ← جذر Nginx (الواجهة المبنية)
├── api/                   ← PHP، خارج الويب
├── deploy/                ← أمثلة Nginx و cron وسكربتات الصيانة
├── docker/mysql/init.sql  ← مخطط القاعدة، يقرأه الـ API عند أول تشغيل
└── .env                   ← الإعدادات والأسرار، خارج الويب
```
لا يحتاج PHP كتابة في مجلدات المشروع: مفتاح الإشعارات يُحفظ في القاعدة، والملفات الوحيدة التي يكتبها عدّادات محاولات الدخول في المجلد المؤقت للنظام (`/tmp`).

```bash
sudo mkdir -p /var/www/daftar && sudo chown $USER:www-data /var/www/daftar
```

## 2. قاعدة البيانات
نفّذ مرة واحدة (`sudo mysql`):
```sql
CREATE DATABASE daftar CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'daftar'@'localhost' IDENTIFIED BY 'كلمة-مرور-طويلة-عشوائية';
GRANT ALL PRIVILEGES ON daftar.* TO 'daftar'@'localhost';
FLUSH PRIVILEGES;
```
- **الجداول تُنشأ تلقائياً** عند أول طلب للـ API، لذلك يحتاج المستخدم صلاحية `CREATE` و `ALTER` (يمنحها `ALL` على هذه القاعدة فقط).
- قاعدة على خادم آخر: أنشئ المستخدم بعنوان الخادم (`'daftar'@'10.0.0.5'`) وضع `DB_HOST` و `DB_PORT` المناسبين.
- في Docker اسم خدمة القاعدة الآن `mysql-004` (كان `db`)؛ `DB_HOST` الافتراضي في `docker-compose.yml` محدَّث تبعاً لذلك.
- لا تستورد `init.sql` يدوياً بشكله الكامل: يحتوي `CREATE DATABASE studio_planner` و `USE`. إن أردت الاستيراد اليدوي:
  ```bash
  grep -viE '^(CREATE DATABASE|USE) ' docker/mysql/init.sql | mysql -u daftar -p daftar
  ```

## 3. ملف `.env`
```bash
cp .env.example .env     # على الخادم داخل /var/www/daftar
chmod 640 .env && sudo chown $USER:www-data .env
```
| المتغير | القيمة على الخادم |
|---|---|
| `APP_ENV` | `production` |
| `DB_HOST` | `127.0.0.1` (وليس `db`) |
| `DB_PORT` | `3306` |
| `DB_NAME` | `daftar` |
| `DB_USER` | `daftar` |
| `DB_PASSWORD` | كلمة مرور المستخدم أعلاه |
| `AUTH_SECRET` | `openssl rand -hex 32` (32 حرفاً فأكثر). تغييره يُخرج كل المستخدمين |
| `ALLOWED_ORIGINS` | فارغ، إلا إن كانت الواجهة على نطاق آخر |
| `PUSH_CONTACT` | `mailto:بريدك@نطاقك` |

`APP_PORT` و `PMA_PORT` و `DB_ROOT_PASSWORD` لـ Docker فقط، تجاهلها هنا.
القيم تُقرأ حرفياً: بلا مسافات حول `=` وبلا تعليق بعد القيمة. في الإنتاج يرفض الـ API كلمة المرور الافتراضية و`AUTH_SECRET` الأقصر من 32 حرفاً.

## 4. رفع الملفات
من جهازك (PowerShell أو Terminal):
```bash
npm ci
npm test && npm run test:php
npm run build
tar -czf release.tgz dist api deploy docker/mysql/init.sql
scp release.tgz USER@SERVER:/tmp/
```
على الخادم:
```bash
cd /var/www/daftar
mkdir -p releases/new && tar -xzf /tmp/release.tgz -C releases/new
rm -rf dist.prev api.prev
[ -d dist ] && mv dist dist.prev;  mv releases/new/dist dist
[ -d api ]  && mv api api.prev;    mv releases/new/api api
rm -rf deploy; mv releases/new/deploy deploy
mkdir -p docker/mysql && cp releases/new/docker/mysql/init.sql docker/mysql/init.sql
rm -rf releases /tmp/release.tgz
```
**لا ترفع:** `node_modules` و `tests` و `.git` و `.env` المحلي.
النسخة السابقة تبقى في `dist.prev` و `api.prev` للتراجع السريع (قسم 8).

## 5. Nginx و PHP-FPM
```bash
sudo cp deploy/nginx.conf.example /etc/nginx/sites-available/daftar   # عدّل server_name ومقبس PHP
sudo ln -s /etc/nginx/sites-available/daftar /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d daftar.example.com                            # HTTPS
```
- مسار مقبس PHP-FPM: `ls /run/php/` (مثل `php8.4-fpm.sock`).
- جذر Nginx هو `dist/` **فقط**؛ لو جعلته جذر المشروع ينكشف `.env`.
- خلف وسيط يُنهي TLS (مثل Cloudflare) يلزم أمران في ملف Nginx:
  1. فعّل `fastcgi_param HTTPS on;` وإلا لا تُوسَم ملفات الجلسة بـ `Secure`.
  2. فعّل كتلة `set_real_ip_from` لاستعادة عنوان الزائر الحقيقي. الـ API يحدّ المحاولات حسب العنوان (التسجيل 5 في الساعة، الدخول 10 كل 5 دقائق)، وبدونها يتشارك **كل الزوار** عدّاداً واحداً باسم الوسيط فيُمنع الموقع كله بسرعة.

## 6. التذكيرات والنسخ الاحتياطي
```bash
sudo cp deploy/daftar.cron.example /etc/cron.d/daftar
sudo install -m 755 deploy/backup.sh /usr/local/bin/daftar-backup.sh
```
- التذكيرات: السكربت يعمل كل دقيقة ويحتاج اتصالاً صادراً بالإنترنت. السجل في `/var/log/daftar-reminders.log`.
- النسخ: يومياً الساعة 3:15 إلى `/var/backups/daftar` (آخر 14 يوماً). **انسخها خارج الخادم**؛ نسخة على نفس القرص ليست حماية.

## 7. أول تشغيل
1. تحقق من الاتصال بالقاعدة:
   ```bash
   curl -s https://daftar.example.com/api/health
   ```
   المتوقع `"status":"healthy"`. إن ظهر `degraded` راجع قسم المشاكل.
2. افتح الموقع وأنشئ حسابك (كلمة المرور 10 أحرف فأكثر).
3. لا يوجد مدير افتراضي بقصد الأمان. اجعل حسابك مديراً:
   ```bash
   sudo mysql daftar -e "UPDATE users SET role='admin' WHERE username='اسم-المستخدم';"
   ```
   بعدها تظهر لك لوحة «المستخدمون والصلاحيات» في الإعدادات.

## 8. التحديث والتراجع
**تحديث:** كرّر قسم 4 فقط. المتصفحات تلتقط الإصدار الجديد تلقائياً لأن `sw.js` لا يُخزَّن.
**تراجع** عن آخر رفع:
```bash
cd /var/www/daftar
mv dist dist.bad && mv dist.prev dist
mv api api.bad  && mv api.prev api
```
التراجع لا يعيد بيانات القاعدة. إن غيّر الإصدار الجديد المخطط فخذ نسخة قبل التحديث.

**تغيير المخطط:** `init.sql` يُنشئ الجداول الناقصة فقط ولا يعدّل جدولاً موجوداً. أي عمود جديد يحتاج ترحيلاً في `ensure_schema()` داخل `api/config.php` (انظر عمود `lang` مثالاً).

## 9. التحقق من مطابقة بنية القاعدة
```bash
cd /var/www/daftar && sudo bash deploy/check-schema.sh daftar
```
يبني قاعدة مرجعية مؤقتة من `init.sql` ويقارن الأعمدة والفهارس والمفاتيح الأجنبية بالقاعدة الحية ثم يحذفها. `< ` سطر ناقص عندك، و`> ` سطر زائد. شغّله بعد كل تحديث يغيّر المخطط. نصف الفروقات تعالجها `ensure_schema()` تلقائياً، لكن أي عمود قديم يتغير نوعه يحتاج تعديلاً يدوياً.

## 10. الاستعادة
```bash
gunzip -c /var/backups/daftar/daftar-2026-12-02.sql.gz | sudo mysql daftar
```

## 11. إدارة القاعدة بـ phpMyAdmin
واجهة phpMyAdmin بصلاحيات كاملة على القاعدة، فلا تفتحها للإنترنت دون حماية. الخيار الأول أسلم لأنه لا يثبّت شيئاً على الخادم ولا يفتح منفذاً.

**أ) نفق SSH + phpMyAdmin على جهازك (الموصى به)**
```bash
ssh -N -L 3307:127.0.0.1:3306 USER@SERVER          # اتركه يعمل في نافذة
docker run --rm -p 127.0.0.1:8082:80 -e PMA_HOST=host.docker.internal -e PMA_PORT=3307 phpmyadmin:latest
```
افتح http://localhost:8082 وادخل بمستخدم `daftar` وكلمة مرور القاعدة. عند الانتهاء أغلق النفق بـ Ctrl+C.

**ب) على الخادم نفسه (Debian/Ubuntu)** — فقط عند الحاجة:
```bash
sudo apt install phpmyadmin          # اختر "No" عند سؤال dbconfig، وبدون اختيار Apache
sudo apt install apache2-utils && sudo htpasswd -c /etc/nginx/.pma-htpasswd اسمك
```
ثم موقع Nginx **مستقل** (نطاق فرعي بـ HTTPS، لا مسار داخل موقع التطبيق):
```nginx
server {
    server_name pma.example.com;           # + شهادة certbot
    root /usr/share/phpmyadmin;
    index index.php;
    allow YOUR_IP;  deny all;              # عنوانك فقط
    auth_basic "Restricted"; auth_basic_user_file /etc/nginx/.pma-htpasswd;
    location / { try_files $uri $uri/ =404; }
    location ~ \.php$ { include snippets/fastcgi-php.conf; fastcgi_pass unix:/run/php/php8.4-fpm.sock; }
}
```
الدخول يتم بمستخدم `daftar`، ولا تستعمل `root`. كلتا الطريقتين لم أجرّبهما على خادم حقيقي.

## مشاكل شائعة
| العَرَض | السبب والحل |
|---|---|
| `/api/health` يعيد `degraded` | بيانات `.env` خاطئة أو `DB_HOST=db`. اختبر: `mysql -u daftar -p -h 127.0.0.1 daftar`. التفاصيل في `/var/log/nginx/error.log` و`journalctl -u php8.4-fpm` |
| الرسالة «Secret settings are invalid» | `DB_PASSWORD` أو `AUTH_SECRET` فارغ أو افتراضي أو أقصر من 32 |
| 502 Bad Gateway | مقبس PHP-FPM في Nginx خاطئ أو الخدمة متوقفة |
| 404 على `/api/...` | `SCRIPT_FILENAME` في Nginx لا يشير إلى `api/index.php` الصحيح |
| تسجيل الدخول لا يثبت | الموقع على HTTP، أو TLS خلف وسيط دون `fastcgi_param HTTPS on` |
| خطأ 429 (محاولات كثيرة) لمستخدمين مختلفين | خلف وسيط دون `set_real_ip_from`؛ راجع قسم 5. للتصفير الفوري: `sudo rm /tmp/studio-rate-*.json` (أو مجلد PHP-FPM المؤقت إن كان `PrivateTmp` مفعلاً) |
| التذكيرات لا تصل | افتح `/var/log/daftar-reminders.log`؛ تحقق من `allow_url_fopen` والاتصال الصادر وأن المتصفح على HTTPS |
| التعديل لا يظهر عند المستخدم | يحدّث الـ Service Worker نفسه عند الزيارة التالية؛ أعد التحميل مرتين |

---

## ملحق: النشر بـ Docker
```bash
cp .env.example .env     # APP_ENV=production وغيّر كل كلمات المرور و AUTH_SECRET
npm ci && npm run build
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```
- خدمة `cron-004` ترسل التذكيرات كل دقيقة: `docker compose logs cron-004`.
- phpMyAdmin غير مفعّل في الإنتاج، ومنفذ MySQL غير منشور.
- في Docker يُنشأ المخطط عند أول تشغيل لقاعدة فارغة؛ و`docker compose down -v` **يحذف كل البيانات**.
- ضع Nginx أو وسيطاً يُنهي HTTPS أمام الحاوية.
