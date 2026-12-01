# المساهمة

- عدّل المصادر فقط (`templates/`, `js/`, `css/`)؛ `dist/` ناتج بناء.
- إضافة حقل أو كيان: `api/repositories/EntityRepository.php` (SCHEMA) و `docker/mysql/init.sql`، المخطط يُنشأ على قاعدة فارغة فقط، ولا توجد ترقيات بعد (أضفها قبل أول إصدار ببيانات حقيقية).
- منطق الواجهة في `js/app/` والنوافذ في `js/views/modal/`.
- ملف JS جديد يُضاف إلى `SCRIPTS` في `webpack.config.js` حسب ترتيب الاعتماد.
- PHP: `declare(strict_types=1)` و PSR-12، والاستعلامات Prepared دائماً.
- لا أسرار داخل Git.
- قبل الـ PR: `npm test && npm run test:php && npm run build`، وأضف اختباراً لأي تغيير في المزامنة.
