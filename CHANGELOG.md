# Changelog

## [Unreleased]
- Foundation Standard 2.2.0: `npm run package` يبني زيب النشر.
### Changed
- Foundation Standard 2.4.0 (بلا الوحدة `tam-sync`: الدخول هنا إلزامي).
- Foundation Standard 2.1.0: الخادم صار Foundation full-stack — `app/` (Controllers · Services · Repositories · Models\User) فوق `app/Core` المشترك، بدل `api/*.php`.
- قاعدة البيانات: `database/migrations/0001_init.sql` (MySQL/SQLite)، أعمدة snake_case (`color_class`)، `updated_ms`/`server_ts` بالملّي ثانية. **القواعد القديمة لا تُرحَّل**: ابدأ بقاعدة جديدة.
- الردود `{ ok, data }` / `{ ok: false, error: { code, message } }`؛ المسارات: `/api/auth/claim`، `/api/users`، `/api/users/{id}/role`، `/api/change-log`.
- الجلسة موقّعة بـ`APP_KEY` (بدل `AUTH_SECRET`)، والكوكيز `p004_auth` · `p004_csrf` · `p004_lang`.
- الصفحات تُرسم بـTwig على الخادم بروابط نظيفة؛ webpack → esbuild + Sass؛ `js/` → `src/js` (kebab-case)، `css/` → `src/sass`، `locales/` + `api/lang/` → `src/i18n/`.
- التصميم الموحّد (Bootstrap 5.3، أحادي اللون، شريط تنقل سفلي على الهاتف، `.app-dialog`، `.app-toast`).
- مفاتيح التخزين المحلي `p004.*`؛ لا ترحيل من المفاتيح القديمة.
- Service Worker من Foundation + `src/sw.extra.js` للتذكيرات. `cron-004` يشغّل `php bin/console reminders:send`.
- الترخيص MIT.

### Removed
- بقايا الدخول المحلي: `gateErrorBox` (أخطاء TAM تظهر كتنبيه من `auth-manager`) وأنماط `.auth-tabs`/`.auth-tab-btn`/`.auth-error-msg`/`.auth-gate-footer`؛ كان ESLint يفشل بـ `errBox` غير المستخدم.
- `api/`، `webpack.config.js`، `deploy/`، `docker-compose.prod.yml`، `dist/`، ترحيل `mazen-planner-v1`، والمعالجات inline (CSP بلا `unsafe-inline` للسكربت).
