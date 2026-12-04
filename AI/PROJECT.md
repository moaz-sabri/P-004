# Daftar (دفتر) — Project Profile (Foundation ID: P-004)

## What this is
An offline-first project/task/appointment/client manager. Works fully without
an account (device-only, localStorage); creating an account syncs data to a
MySQL backend and keeps working offline via a sync queue. Multi-page app:
Twig templates build to static HTML, vanilla JS (no framework) handles state
and rendering, PHP (no framework) handles the API and sync/conflict logic.

Foundation's standard docs (`core/standards/*.md`) describe a classic
Slim/Eloquent PHP stack. This project predates and diverges from that in
specific, deliberate ways documented below — those divergences are not gaps,
they are this project's own architecture, already extensively documented in
`docs/ARCHITECTURE.md`, `docs/DEVELOPMENT.md` and `docs/DEPLOYMENT.md`.

## Stack
- Frontend: Vanilla JS (`js/`, no framework — each file self-registers on
  `window`, load order in `webpack.config.js`'s `SCRIPTS` matters), Twig
  templates (`templates/`) built to static HTML at build time, CSS (`css/`),
  Webpack bundling
- Backend: PHP 8.2+ (8.4 in CI), no framework — `api/index.php` routes
  requests directly; `api/repositories/` and `api/services/` already provide
  Foundation-equivalent separation (data access vs. business rules) without
  the Controller/Model naming
- Database: MySQL 8, schema in `docker/mysql/init.sql` (idempotent
  `CREATE TABLE IF NOT EXISTS`), forward-only migrations via `ensure_schema()`
  in `api/config.php` — there is no `database/migrations/` folder of
  versioned files; schema evolution is handled by this single function
  by design (see `docs/DEVELOPMENT.md` §"حقل جديد")
- i18n: ar/en/de, both server-side (`api/lang.php`, `api/lang/`) and
  client-side (`locales/*.json`)
- Offline: Service Worker caches UI assets only (never `/api`); sync queue
  and conflict resolution documented in full in `docs/ARCHITECTURE.md`

## Foundation alignment status
| Area | Status |
|---|---|
| Docker service naming (`{service}-{project_id}`) | ✅ fixed by this pass — `web`/`php`/`db`/`cron`/`phpmyadmin` → `web-004`/`app-004`/`mysql-004`/`cron-004`/`phpmyadmin-004` (container_name updated to match; was the stale `studio_planner_*` prefix left over from before the project was renamed to Daftar) |
| MySQL not exposed externally by default | ✅ already compliant |
| Health checks on core services | ✅ already present (MySQL healthcheck; app/web depend on it) |
| `.env.example` provided, secrets excluded from git | ✅ already compliant |
| Security headers | ⚠️ partial — nosniff/X-Frame-Options/XSS-Protection/Referrer-Policy present in `docker/nginx/default.conf`; **no CSP yet**. Withheld deliberately: the Twig templates/JS haven't been checked for inline `<script>`/`style="…"` that a strict CSP would break. Needs a real-browser pass before adding one (same caution applied to P-002) |
| Prepared statements / PDO | ✅ already compliant (`docs/DEVELOPMENT.md` confirms Prepared Statements throughout) |
| Rate limiting, secret validation, no default admin | ✅ already implemented — exceeds Foundation's baseline security standard |
| Layered separation (Controller→Service→Repository equivalent) | ✅ already present in spirit: `api/repositories/` (data access) + `api/services/` (business rules); `api/index.php` plays the routing role. Foundation's literal `app/Controllers/`, `app/Models/` folders do not apply to this flat-router design and renaming into them would break the documented, already-working structure |
| `database/migrations/` (versioned SQL files) | ⛔ not applicable — this project uses a single idempotent `init.sql` + `ensure_schema()` forward-migration function by deliberate design; converting to versioned migration files would be a architecture change, not a compliance fix |
| `AI/` documentation | ✅ added by this pass (this file + `RULES.md` + `WORKFLOW.md`) |

## Where things live
See `docs/ARCHITECTURE.md` for the sync/conflict model and data flow,
`docs/DEVELOPMENT.md` for the full file map and local workflow, and
`docs/DEPLOYMENT.md` for both the Docker and bare-metal (Nginx+PHP-FPM)
deployment paths.
