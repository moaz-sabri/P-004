# Rules for AI-assisted work on Daftar (P-004)

1. **Do not introduce a framework.** No Slim, no Eloquent, no bundler-managed
   PHP autoloading beyond what's already there. The flat `api/index.php`
   router and vanilla-JS `window`-registration pattern are deliberate — see
   `docs/DEVELOPMENT.md` §"كيف يعمل" for why.

2. **Schema changes never touch a released `init.sql` table definition
   directly for existing deployments.** Add new columns/tables to `init.sql`
   (for fresh databases) **and** add a forward migration inside
   `ensure_schema()` in `api/config.php` (for existing databases). Skipping
   the second step silently breaks every deployed instance — `init.sql`
   only runs on an empty database.

3. **Every DB query goes through `api/repositories/EntityRepository.php`
   (or an equivalent repository) using PDO prepared statements.** Never
   build a query by string-concatenating user input.

4. **User-controlled text destined for `innerHTML` must pass through
   `StudioUtils.escapeHtml`** (client) or the equivalent server-side escaping.
   No raw interpolation of user content into HTML.

5. **`localStorage` keys (`studio_*`) are a migration boundary.** Never
   rename or restructure one without a compatibility path — doing so loses
   local, unsynced user data for anyone who hasn't logged in.

6. **The sync protocol's invariants are load-bearing — do not relax them:**
   - every mutation carries an `operation_id`; duplicates are ignored
   - conflicting edits (server copy newer, or target deleted) are surfaced
     as **conflicts**, never silently overwritten
   - shared-space fields that belong to the owner are rejected server-side,
     not merely hidden client-side
   See `docs/ARCHITECTURE.md` for the full flow.

7. **Rate limiting depends on the real client IP.** Any change to how the
   app sits behind a reverse proxy must also update `set_real_ip_from`
   (bare-metal) or the equivalent Docker-network trust config — otherwise
   every visitor behind that proxy shares one rate-limit bucket and the
   whole site gets locked out together (`docs/DEPLOYMENT.md` §5 documents
   this exact failure mode).

8. **No CSP has been added yet — do not add one blindly.** The existing
   Twig templates and JS have not been verified free of inline
   `<script>`/`style="…"`/`onclick=`. Adding `Content-Security-Policy`
   without that check first risks silently breaking the UI. Verify in a
   real browser (console errors on CSP violations) before deploying one.

9. **Docker service naming follows Foundation's `{service}-{project_id}`
   convention**: `web-004` (nginx), `app-004` (PHP-FPM), `mysql-004`,
   `cron-004`, `phpmyadmin-004` (tools profile only). `DB_HOST` default is
   now `mysql-004`, not `db` — any new doc, script or compose override must
   use the new names.

10. **MySQL is never published externally** (no `ports:` on `mysql-004` in
    `docker-compose.yml`). Keep it that way; use an SSH tunnel for ad-hoc
    external DB access, as `docs/DEPLOYMENT.md` §11 already documents.

11. **No default admin account exists, by design.** The first registered
    user is promoted to admin manually via a documented SQL statement
    (`docs/DEPLOYMENT.md` §7). Do not add a seeded admin account.

12. **"Never declare success without running it."** Before calling a change
    done: `npm test`, `npm run test:php`, and `npm run build` must all pass.
    If the change touches the API, also run the live API test suite against
    a throwaway/test database only — never against real user data
    (`docs/DEVELOPMENT.md` §"الاختبارات" explicitly warns about this).

13. **No PHP/Composer/Eloquent/Slim artifacts belong in this repo**, and no
    `database/migrations/*.sql` folder should be added as a literal
    Foundation-template exercise — this project's single-`init.sql` +
    `ensure_schema()` approach is the deliberate, already-documented
    migration strategy. If a future task asks to "apply Foundation
    structure" literally here, stop and clarify with the user first.
