# Workflow — Daftar (P-004)

## First-time setup
```bash
cp .env.example .env      # set real passwords and AUTH_SECRET
npm install
npm run build              # output in dist/
docker compose up -d --build
```
App: http://localhost:8080 — create the first account from the registration
screen, then promote it to admin per `docs/DEPLOYMENT.md` §7.

## Daily development
```bash
npm run dev                # rebuilds dist/ on every change; refresh the browser
docker compose logs -f app-004
```
- Optional phpMyAdmin: `docker compose --profile tools up -d` →
  http://localhost:8081 (login with `root`/`DB_ROOT_PASSWORD`, or
  `DB_USER`/`DB_PASSWORD`)
- Enable "Update on reload" in devtools — the Service Worker caches UI assets
- Never edit `dist/` by hand — it's a build artifact, wiped on every build

## Tests (before every commit)
```bash
npm test
npm run test:php
npm run build
```
Live API test (throwaway/test database only):
```bash
# with Docker
API_URL=http://localhost:8080/api npm run test:api

# without Docker
php -S 127.0.0.1:8099 api/index.php &
API_URL=http://127.0.0.1:8099/api npm run test:api
```
CI (`.github/workflows/ci.yml`) runs all of the above on every push.

## Docker services (renamed this pass — see below)
| Role | Service key | Container name | Notes |
|---|---|---|---|
| Nginx | `web-004` | `web-004` | port `${APP_PORT:-8080}` |
| PHP-FPM | `app-004` | `app-004` | internal only |
| MySQL | `mysql-004` | `mysql-004` | never published externally |
| Reminders cron | `cron-004` | `cron-004` | runs `send_reminders.php` every 60s |
| phpMyAdmin | `phpmyadmin-004` | `phpmyadmin-004` | `--profile tools` only, `127.0.0.1` only |

```bash
docker compose up -d --build
docker compose ps
docker compose logs -f app-004
docker compose down
```

## Bare-metal deployment
See `docs/DEPLOYMENT.md` in full — covers folder layout, database setup,
`.env`, file upload/release process, Nginx+PHP-FPM config, reminders cron,
backups, first-run admin promotion, update/rollback, and a schema-diff
script (`deploy/check-schema.sh`).

## What this pass changed (2026-12-04)
- **Docker service renaming** to Foundation's `{service}-{project_id}`
  convention across `docker-compose.yml`, `docker-compose.prod.yml`,
  `docker/nginx/default.conf` (`fastcgi_pass`), `.env.example`,
  `docs/DEVELOPMENT.md`, `docs/DEPLOYMENT.md`, and `deploy/check-schema.sh`'s
  example command:
  - `web` → `web-004`
  - `php` → `app-004`
  - `db` → `mysql-004`
  - `cron` → `cron-004`
  - `phpmyadmin` → `phpmyadmin-004`
  - `container_name` values changed from the stale `studio_planner_*`
    prefix (left over from before the project was renamed to Daftar) to
    match the new service keys.
- **`DB_HOST` default** changed from `db` to `mysql-004` in
  `docker-compose.yml`'s env fallback and in `.env.example`.
- Added this `AI/` folder. No code, security-header, i18n, or testing
  changes were made beyond the rename — see `AI/PROJECT.md` for the full
  compliance comparison, including the deliberate CSP gap (needs a
  real-browser check first) and why `database/migrations/` doesn't apply
  here.

### ⚠️ Action needed on your machine
Your local `.env` file still has `DB_HOST=db` (left untouched — this tool
cannot write `.env` files directly, and it holds real secrets). **Before
running `docker compose up` again**, open `.env` and change that one line to:
```
DB_HOST=mysql-004
```
Everything else in `.env` is unaffected.

## Verify on your own machine
```bash
cd C:\Users\GySab\Desktop\P-004
# first: edit .env → DB_HOST=mysql-004  (see note above)
docker compose down -v
docker compose up -d --build
docker compose ps                     # web-004, app-004, mysql-004, cron-004 all healthy/running
curl http://localhost:8080/api/health # expect {"status":"healthy"}
npm test && npm run test:php
```
