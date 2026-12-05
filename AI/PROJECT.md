# P-004 — Daftar (دفتر)

## ما هو
مخطط Offline-First: أجندة (مهام، مواعيد، دوام أسبوعي، تسليمات)، مشاريع بقائمة أو كانبان، جهات. يعمل كاملاً على الجهاز بلا حساب؛ مع الحساب يزامن مع الخادم، ويشارك مع العائلة، ويرسل تذكيرات Web Push.

## النوع
`full-stack` — راجع `foundation.json` (cron مفعّل في Docker، Redis لا).

## المجالات
| المجال | الملفات |
|---|---|
| الحالة المحلية | `src/js/services/store.js` (`StudioStore`) |
| المزامنة | `src/js/services/sync-manager.js` ↔ `/api/sync` → `SyncService` → `EntityRepository` + `ChangeLogRepository` |
| الحساب | `src/js/services/auth-manager.js` ↔ `AuthService` (توكن HS256 بـ`APP_KEY`) |
| العائلة | `src/js/ui/views/family-panel.js` ↔ `SpaceService` + `SpaceRepository` |
| التذكيرات | `src/js/ui/views/reminders.js` + `src/sw.extra.js` ↔ `PushService` · `ReminderService` · `WebPush` |
| الصفحات | `templates/pages/*.twig` + `src/js/ui/views/*` |

## خاص بهذا المشروع
- واجهة من وحدات كلاسيكية على `globalThis` (`Studio*`) يجمعها esbuild بترتيب `src/js/main.js`؛ الجديد يُكتب ES modules.
- لا معالجات inline: `data-run` (`src/js/ui/actions.js`).
- كل الطلبات عبر `StudioUtils.api()`؛ الأخطاء بـ`err.code` (`auth_required`, `offline` …).
- ثلاث لغات (ar, en, de)؛ أي نص جديد في الثلاثة.
- اختبارات PHP تعمل على SQLite في الذاكرة: لا SQL خاص بـMySQL في المستودعات (استعمل query builder).
