# التطوير — Daftar

## الأوامر
```bash
npm install
npm run dev        # بناء + مراقبة
npm run check      # معيار Foundation + الترجمات
npm test           # eslint + node --test (store, sync-manager)
npm run build      # → public/assets/ + public/sw.js
API_URL=http://127.0.0.1:8004/api npm run test:api   # على قاعدة تجريبية: ينشئ حسابات
```
Docker: `docker compose up -d` → http://127.0.0.1:8004 · phpMyAdmin http://127.0.0.1:9004 · `docker compose exec app-004 composer test`

أوامر الخادم: `php bin/console db:install [--fresh]` · `php bin/console db:status` · `php bin/console reminders:send` · `php bin/console help`.

## أين أضيف

| الشيء | المكان |
|---|---|
| صفحة | `PageController::PAGES` + `templates/pages/<name>.twig` + `foundation.json` → `build.pages` (للعمل دون إنترنت) |
| رابط في التنقل | `templates/partials/nav.twig` + أيقونة في `templates/icons/` |
| نقطة API | `app/routes.php` → Controller → Service (القواعد) → Repository (الاستعلام) |
| حقل لكيان متزامن | عمود في `database/schema.sql` (ثم `db:install --fresh`) + `EntityRepository::SCHEMA` + `src/js/services/store.js` |
| صلاحية دور | `app/Services/AccessPolicy.php` |
| أمر طرفية | `app/Config/commands.php` |
| نص واجهة | `src/i18n/{ar,en,de}.json` (كل اللغات) ثم `{{ t('key') }}` مع `data-i18n="key"` في Twig، أو `I18n.t("key")` في JS، أو `Lang::t('key')` في PHP |
| زر في HTML مولّد | `data-run="StudioModalView.method"` + `data-args="[…]"` (لا `onclick`) |
| مفتاح تخزين محلي | `p004.<name>` |
| أنماط | `src/sass/_*.scss` بالمتغيرات فقط (`var(--ink)`, `var(--paper)` …)، بعد `@import "foundation/index"` |
| مكوّن واجهة عام | `src/js/foundation/ui/` في Foundation (ليس هنا) |

### قواعد خاصة بهذا المشروع
- ترتيب الاستيراد في `src/js/main.js` هو ترتيب الاعتماد: كل وحدة تقرأ ما قبلها من `globalThis`.
- كل طلب للخادم يمر من `StudioUtils.api()`: يضيف الجلسة و`X-CSRF-Token` ويعيد `data` أو يرمي خطأ بـ`code`.
- البيانات تبقى على الجهاز دائماً؛ الخادم نسخة متزامنة لا مصدر وحيد. لا تحذف بيانات محلية إلا عند الخروج الصريح أو تغيّر الحساب.
