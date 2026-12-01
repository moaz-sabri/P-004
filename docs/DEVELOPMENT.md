# دليل المطوّر

للصورة العامة وسير المزامنة: [ARCHITECTURE.md](ARCHITECTURE.md). للنشر: [DEPLOYMENT.md](DEPLOYMENT.md).

## المتطلبات
- Node.js 22
- Docker + Docker Compose
- PHP 8.4 محلياً (اختياري، لاختبارات PHP)

## التشغيل أول مرة
```bash
cp .env.example .env      # غيّر كلمات المرور و AUTH_SECRET
npm install
npm run build
docker compose up -d --build
```
التطبيق على http://localhost:8080

## العمل اليومي
```bash
npm run dev               # يعيد بناء dist/ عند كل تعديل، ثم حدّث المتصفح
docker compose logs -f php
```
- الـ Service Worker يخزّن الملفات: فعّل «Update on reload» في أدوات المطوّر.
- لا تعدّل `dist/` أبداً.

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
| التنسيق | `css/` |
| API | `api/` (التوجيه في `index.php`) |
| مخطط القاعدة | `docker/mysql/init.sql` |

## وصفات
**صفحة جديدة**
1. `templates/pages/<name>.twig` يرث `layouts/app.twig` ويحدد `page` و`activeTab` و`title` و`heading` و`description`.
2. تبويب في `templates/partials/nav.twig` وأيقونة `templates/icons/<name>.twig`.
3. المسار في `js/router.js` وفي `devServer` داخل `webpack.config.js`.
4. الرسم في `js/app/render.js`.

**ملف JS جديد:** أضفه إلى `SCRIPTS` في `webpack.config.js` بعد ما يعتمد عليه.

**حقل جديد**
1. `docker/mysql/init.sql`
2. `SCHEMA` في `api/repositories/EntityRepository.php`
3. `js/store.js` (الإضافة و `applyServerChanges`)
4. النافذة في `templates/dialogs/` وقراءتها في `js/views/modal/entities.js`
5. اختبار، وسطر في [PRODUCT.md](PRODUCT.md)

## الاختبارات (قبل كل commit)
```bash
npm test
npm run test:php
npm run build
API_URL=http://localhost:8080/api npm run test:api   # على قاعدة تجريبية فقط
```

## قواعد
- PHP: `declare(strict_types=1)` و PSR-12 واستعلامات Prepared.
- أي نص من المستخدم داخل `innerHTML` يمر عبر `StudioUtils.escapeHtml`.
- لا تغيّر مفاتيح `localStorage` (`studio_*`) دون ترحيل، فتضيع بيانات المستخدم.
- لا أسرار داخل Git.

## مشاكل شائعة
| المشكلة | الحل |
|---|---|
| التعديل لا يظهر | حدّث الـ Service Worker |
| تغيّر `init.sql` ولم يتغير شيء | المخطط يُنشأ على قاعدة فارغة. `docker compose down -v` **يحذف كل البيانات** |
| `Cannot find module 'twig'` | `npm install` |
