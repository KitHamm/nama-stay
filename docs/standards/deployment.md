# Build and deployment

## Builds are standalone, always

`output: "standalone"`. The scripts in the project-kit `templates/scripts/` folder do the work. Install them with
`project-kit init` (or `add app-scripts` / `db-scripts` / `add-app-scripts <app>`); see the README that lands beside them. **The scripts are never edited**: all config, secret or not, goes in the
gitignored `.deploy.env` beside them, so `project-kit update` can always replace the scripts. Where they go:

| Command | Result |
| --- | --- |
| `npm run build:local` (`build-standalone.sh`) | Standalone build in `dist/<app>/` for running locally. |
| `npm run build:deploy` (`build-standalone.sh --deployable`) | Build in `$BASE/<app>` (a `/mnt/…` Windows path) for manual upload. No migrations. |
| `npm run build:deploy:server` (`build-standalone-deploy.sh`) | Build, upload to a new release folder, switch to it, check that the app answers. If it doesn't, the release before it is put back. |
| `npm run rollback:server` (`… --rollback`) | Go back to the release before the live one, in seconds and without a build. |
| `npm run db:deploy:server` (`migrate-deploy.sh`) | Upload the migration bundle and run `prisma migrate deploy` on the server. No app build or restart. Prisma projects only; in a monorepo it runs in `packages/db` (`--package` writes `$BASE/<db>` for a manual upload instead). |
| `npm run build:deploy:dev:server` (`… --dev`) | Same as `build:deploy:server`, but to the staging copy (`dev.<domain>`): `-dev` is added to the remote folder and PM2 process name. Set the dev site URL in the script. Shares the production database. **Public apps only** (see below). |

- **Staging (`--dev`, `build:deploy:dev:server`) and the `dev.` subdomain apply ONLY to the public app.** A project
  has at most one staging site, `dev.<publicdomain>` (`dev.example.com`), for its public-facing app. There is never
  a `dev.dashboard.<publicdomain>`, `dev.<anything>.<publicdomain>` or a staging copy of any other app (dashboard,
  admin, API...). Only the public app's `package.json` gets a `build:deploy:dev:server` script; every other app
  has `build:deploy:server` alone. This is separate from the local domain (`<app>.<project>.dev`, `environment.md`), which is a
  hosts-file name for local development, not a deployed site.
- The scripts copy `.next/static` and `public/` into the standalone folder, strip `.env*`, copy with `cp -rL`
  (symlinks; the Windows mount can't store them), and find `server.js` wherever it's nested (monorepo).
- Every project-specific value (`APP_NAME`, `PM2_PROCESS`, `REQUIRED_BUILD_ENV`, `BASE`, `REMOTE`, `SSH_PORT`, `KEY`,
  `DB_NAME`, `PROD_DATABASE_URL`, ...) lives in a `.deploy.env` beside each scripts folder, which **must be
  gitignored**; the scripts refuse to run otherwise. Everything else in `scripts/` is safe to commit, and
  `.deploy.env.example` documents every variable.

## The server

- One DigitalOcean Ubuntu droplet. nginx terminates TLS and reverse-proxies each hostname to its app's port
  (one `server_name` block per app).
- Each app is its own PM2 process running `node server.js` (monorepo: `apps/<name>/server.js`), configured in
  the PM2 ecosystem file (`cwd`, `script: "server.js"`, `NODE_ENV=production`, `HOSTNAME=127.0.0.1`, `PORT`,
  and all app env vars in `env_production`; the ecosystem must always be started with `--env production`). The standalone server binds to `HOSTNAME`, not `HOST`. Run
  `pm2 save` and `pm2 startup` so processes survive a reboot. Every app deploys independently. See
  `templates/config/ecosystem.config.example.js` for the entry to copy into the server's file.
- nginx: one vhost file per hostname in `/etc/nginx/sites-available/`, HTTP only (certbot adds SSL and the
  HTTP -> HTTPS redirect). On the main public domain `www.<host>` always 301-redirects to the bare `<host>` and certbot is run with both
  names; subdomain apps delete the `www` block. It proxies `/` to the app's
  `127.0.0.1:<PORT>`. See `templates/config/nginx-vhost.conf`.
- App files: `/var/www/<app>/releases/<date>-<time>-<commit>/`, with `/var/www/<app>/current` linking to the live one.
  Every deploy is a new folder and only the newest few are kept, so nothing that must survive a deploy may live there.
- **A rollback changes the code, not the database.** So a migration must work with the release that is live now as well as
  the next one: add first, and remove a column or table only in a later release, once nothing uses it.
- Switching restarts the app, which takes a second or two. A release that doesn't start is live for as long as the check
  waits (`HEALTH_TIMEOUT`, 60 seconds at most) before the old one is back.
- What the hosting means for code:
  - No platform scheduler. Periodic work (expiring holds, reminders, polling) runs from system `cron` calling
    an authenticated route, or a small PM2-managed worker — never an in-process timer (it runs once per
    instance and dies on restart). Correctness must not depend on the schedule firing.
  - In-memory caches and rate limiters are per-process. That's fine on one PM2 instance; if clustered, shared
    state moves to Postgres.
  - Webhooks needing a raw body (Stripe) need a route nginx passes through unmodified.
  - Logs go to stdout/stderr and are read with `pm2 logs`. Warnings and errors also go to Kit's dashboard (below).
  - PDFs and other generated files must be produced by plain Node libraries, not a headless browser.
- The PM2 ecosystem file holds production credentials and lives **only on the server**. NEVER add an
  ecosystem config (`ecosystem.config.js` or similar) to a repository, and keep it gitignored.

## Running in production

A site is not finished when it is deployed. Every production app has these three, and Kit hears about a problem before a
visitor reports it.

**1. A health page, watched from outside the server.** `app/api/health/route.ts` answers 200 when the app can do its job,
and 503 when it can't reach its database. It says nothing else, because anyone can open it. `proxy.ts` must let it through:
a redirect to sign-in counts as down.

```ts
import { connection } from "next/server";
import { createLogger } from "@kithamm/logger";
import { prisma } from "@/lib/prisma";
import { toError } from "@/lib/to-error";

const log = createLogger("health");

export async function GET() {
	await connection(); // answer each request, never from the build
	try {
		await prisma.$queryRaw`SELECT 1`;
		return Response.json({ ok: true });
	} catch (error) {
		// A warning, not an error: this is asked every few minutes, and each error sends Kit an email.
		log.warn("Health check failed", undefined, toError(error));
		return Response.json({ ok: false }, { status: 503 });
	}
}
```

Without a database, leave out the query. Set `HEALTH_PATH="/api/health"` in `.deploy.env`, so a deploy uses it too. Kit adds
a DigitalOcean Uptime check on `https://<host>/api/health` for each hostname, with alerts for downtime and for the
certificate running out.

**2. Errors are reported.** `instrumentation.ts` logs every server error nothing else caught:

```ts
import type { Instrumentation } from "next";
import { createLogger } from "@kithamm/logger";
import { toError } from "@/lib/to-error";

const log = createLogger("requestError");

export const onRequestError: Instrumentation.onRequestError = (error, request, context) => {
	// The path without its query string, and no headers: those carry tokens and the session cookie.
	log.error("Request failed", { path: request.path.split("?")[0], method: request.method, routePath: context.routePath, routeType: context.routeType }, toError(error));
};
```

With `KMT_LOG_ENDPOINT`, `KMT_LOG_SOURCE_ID` and `KMT_LOG_API_KEY` set in the PM2 entry, `@kithamm/logger` also sends every
`warn` and `error` to Kit's dashboard, which emails Kit about errors. Production only: leave them out of `.env.local`.
The dashboard doesn't report to itself. So what is logged leaves the server: **a log line holds ids, never a name, email
address, form contents or token.** Errors in the visitor's browser are not reported.

**3. The database is backed up every night, and the backup is tested.** `deploy/server-backup.sh` runs on the server, once
for all its databases: it dumps each one, restores the dump into a scratch database to prove it works, and copies it off the
server. A new project's database is included without doing anything. An uploads folder has to be added to its `FILE_PATHS`.
Setting it up is in `deploy/droplet-hardening.md`, and restoring is at the top of the script.
