# دليل المطوّر

للصورة العامة وسير المزامنة: [ARCHITECTURE.md](ARCHITECTURE.md). للنشر على الخادم: [DEPLOYMENT.md](DEPLOYMENT.md). للترجمة: [I18N.md](I18N.md).

## المتطلبات
- Node.js 22
- Docker + Docker Compose (للتشغيل المحلي)
- PHP 8.2+ محلياً (اختياري، لاختبارات PHP)

## التشغيل أول مرة
```bash
cp .env.example .env      # غيّر كلمات المرور و AUTH_SECRET
npm install
npm run build
docker compose up -d --build
```
التطبيق على http://localhost:8080 — أنشئ أول حساب من شاشة التسجيل.

## العمل اليومي
```bash
npm run dev               # يعيد بناء dist/ عند كل تعديل، ثم حدّث المتصفح
docker compose logs -f app-004
```
- phpMyAdmin (اختياري): `docker compose --profile tools up -d` ثم http://localhost:8081. الدخول بـ `root` و`DB_ROOT_PASSWORD`، أو بـ `DB_USER` و`DB_PASSWORD`.
- الـ Service Worker يخزّن الملفات: فعّل «Update on reload» في أدوات المطوّر.
- لا تعدّل `dist/` أبداً، فهو ناتج بناء ويُحذف عند كل بناء.

## كيف يعمل
1. **البناء:** `webpack` يحوّل قوالب Twig في `templates/pages/` إلى صفحات HTML ثابتة، ويجمع كل ملفات JS في حزمة واحدة بالترتيب المكتوب في `SCRIPTS` داخل `webpack.config.js`، والـ CSS في ملف واحد.
2. **الواجهة:** JavaScript بلا إطار. كل ملف دالة تُنفَّذ فوراً وتضع نفسها على `window` (مثل `StudioStore`، `I18n`)، لذلك **الترتيب في `SCRIPTS` مهم**.
3. **البيانات:** تُحفظ أولاً في `localStorage` (المفاتيح `studio_*`)، فيعمل التطبيق بدون إنترنت ودون حساب.
4. **المزامنة:** عند وجود حساب تُسجَّل كل عملية في طابور وتُرسل إلى `/api/sync`، والخادم يكتشف التعارضات. التفاصيل في [ARCHITECTURE.md](ARCHITECTURE.md).
5. **الـ API:** PHP بلا إطار؛ `api/index.php` يوجّه الطلبات، و`api/config.php` فيه الاتصال بالقاعدة والجلسات.

## بنية المشروع
```text
api/
  index.php            توجيه الطلبات
  config.php           القاعدة، .env، الجلسات، الحدّ من المحاولات
  auth.php sync.php sync_resolve.php space.php push.php change_log.php
  repositories/        قراءة وكتابة الكيانات المتزامنة
  services/            المزامنة، التذكيرات، Web Push
  bin/send_reminders.php   يُشغَّل كل دقيقة (cron)
  lang.php lang/       رسائل الخادم بالعربية والإنجليزية والألمانية
templates/             Twig: layouts و pages و partials و dialogs و settings
js/                    الواجهة (store و views و app و i18n)
css/                   التنسيق
locales/               ترجمات الواجهة (ar و en و de)
docker/                Nginx و PHP ومخطط MySQL (init.sql)
deploy/                أمثلة النشر بدون Docker (nginx و cron و backup)
tests/                 اختبارات JS و PHP
```

## الـ API
| المسار | الغرض |
|---|---|
| `GET /api/health` | فحص الاتصال بالقاعدة |
| `/api/auth/login` `register` `logout` `me` | الحساب والجلسة |
| `/api/auth/claim_local_data` | ربط بيانات الجهاز بالحساب بعد التسجيل |
| `/api/auth/list_users` `update_role` | إدارة المستخدمين (للمدير فقط) |
| `/api/sync` | رفع العمليات المعلقة وجلب التغييرات |
| `/api/sync/resolve` | حسم تعارض |
| `/api/space` | مساحة العائلة: إنشاء، انضمام، مغادرة، رمز جديد، أدوار |
| `/api/push` | تفعيل التذكيرات على الجهاز وتجربتها |
| `GET /api/changelog` | سجل التغييرات |

الرد دائماً JSON، والأخطاء `{"success": false, "error": "..."}` بلغة المستخدم.

## قاعدة البيانات
- المخطط في `docker/mysql/init.sql`، وكل جملة فيه `CREATE TABLE IF NOT EXISTS`.
- في Docker يُنفَّذ عند أول تشغيل لقاعدة **فارغة**. وعلى أي خادم، الـ API نفسه ينشئ الجداول الناقصة عند أول طلب (`ensure_schema` في `api/config.php`).
- **`init.sql` لا يعدّل جدولاً موجوداً.** لإضافة عمود: ضعه في `init.sql` للقواعد الجديدة، **وأضف ترحيلاً** في `ensure_schema()` للقواعد القائمة (مثال: عمود `lang` في `push_subscriptions`).
- كل عملية قراءة أو كتابة بـ Prepared Statements عبر PDO.

## أين أعدّل؟
| المطلوب | المكان |
|---|---|
| هيكل مشترك (رأس، تنقل) | `templates/layouts/` و `templates/partials/` |
| محتوى صفحة | `templates/pages/` |
| نافذة | `templates/dialogs/` ومنطقها `js/views/modal/` |
| بطاقة في الإعدادات | `templates/settings/` |
| رسم المحتوى | `js/views/` و `js/app/render.js` |
| الأحداث | `js/app/events.js` |
| البيانات والقواعد | `js/store.js` |
| نص ظاهر للمستخدم | `locales/*.json` (انظر [I18N.md](I18N.md)) |
| التنسيق | `css/` |
| API | `api/` (التوجيه في `index.php`) |
| مخطط القاعدة | `docker/mysql/init.sql` |

## وصفات
**صفحة جديدة**
1. `templates/pages/<name>.twig` يرث `layouts/app.twig` ويحدد `page` و`activeTab` و`title` و`heading` و`description` (مفاتيح ترجمة).
2. تبويب في `templates/partials/nav.twig` وأيقونة `templates/icons/<name>.twig`.
3. المسار في `js/router.js` وفي `devServer` داخل `webpack.config.js`، وقاعدة التوجيه في Nginx إن لزم.
4. الرسم في `js/app/render.js`.

**ملف JS جديد:** أضفه إلى `SCRIPTS` في `webpack.config.js` بعد ما يعتمد عليه (و`i18n.js` أولاً دائماً).

**نص جديد:** أضف المفتاح في الملفات الثلاثة `locales/{ar,en,de}.json`، ثم `I18n.t("key")` في JS أو `{{ t('key') }}` مع `data-i18n="key"` في Twig. لا تكتب نصاً ظاهراً مباشرة في الكود.

**حقل جديد**
1. `docker/mysql/init.sql` + ترحيل في `ensure_schema()`
2. `SCHEMA` في `api/repositories/EntityRepository.php`
3. `js/store.js` (الإضافة و `applyServerChanges`)
4. النافذة في `templates/dialogs/` وقراءتها في `js/views/modal/entities.js`
5. اختبار، وسطر في [PRODUCT.md](PRODUCT.md)

## الاختبارات (قبل كل commit)
```bash
npm test
npm run test:php
npm run build
```
اختبار الـ API الحيّ (على قاعدة تجريبية فقط، لا تشغّله على بيانات حقيقية):
```bash
# مع Docker
API_URL=http://localhost:8080/api npm run test:api

# بدون Docker: MySQL محلي ومتغيرات DB_* و AUTH_SECRET في البيئة
php -S 127.0.0.1:8099 api/index.php &
API_URL=http://127.0.0.1:8099/api npm run test:api
```
الـ CI (`.github/workflows/ci.yml`) يشغّل كل ذلك على كل push.

## قواعد
- PHP: `declare(strict_types=1)` و PSR-12 واستعلامات Prepared.
- أي نص من المستخدم داخل `innerHTML` يمر عبر `StudioUtils.escapeHtml`.
- لا تغيّر مفاتيح `localStorage` (`studio_*`) دون ترحيل، فتضيع بيانات المستخدم.
- لا أسرار داخل Git: `.env` مستبعد، و`.env.example` فيه قيم وهمية فقط.
- CSS: خصائص منطقية (`inset-inline-start` و`margin-inline-end`) بدل `left` و`right`، ليعمل الاتجاهان.

## مشاكل شائعة
| المشكلة | الحل |
|---|---|
| التعديل لا يظهر | حدّث الـ Service Worker (Update on reload) |
| تغيّر `init.sql` ولم يتغير شيء | يُنفَّذ على قاعدة فارغة فقط. أضف ترحيلاً في `ensure_schema()`. و`docker compose down -v` **يحذف كل البيانات** |
| `Cannot find module 'twig'` | `npm install` |
| `I18n is not defined` | `js/i18n.js` يجب أن يكون أول عنصر في `SCRIPTS` |
| `Secret settings are invalid` محلياً | `APP_ENV=production` مع كلمات مرور افتراضية؛ استخدم `development` محلياً |
