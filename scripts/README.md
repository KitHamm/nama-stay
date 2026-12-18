# Standalone build & deploy scripts

Scripts for building a Next.js `output: 'standalone'` app, either locally, as a package you upload by hand,
or pushed straight to a server, plus a separate script for Prisma migrations. They are installed by the
`project-kit` CLI (`init`, or `add app-scripts` / `db-scripts` / `add-app-scripts`), which tracks them so
`project-kit update` can refresh them. Because you never edit them, an update always replaces them cleanly.

## Where they live

| Project | App scripts | DB scripts |
| --- | --- | --- |
| Standard app, no database | `scripts/` | none |
| Standard app with a database | `scripts/` | `scripts/` (same folder) |
| Monorepo | `apps/<app>/scripts/`, one folder per app | `packages/db/scripts/` (once) |

There is exactly one migration script per project. App folders never contain `migrate-deploy.sh`, so
there is no ambiguity about where to run a migration from. Add another monorepo app later with
`npx @kithamm/project-kit add-app-scripts <app>`.

| File | Purpose |
| --- | --- |
| `_common.sh` | Helpers shared by every script (SSH connection, loads `.deploy.env`). Sourced; in every folder. |
| `.deploy.env.example` | Every variable the scripts read, with defaults. Copy it to the gitignored `.deploy.env`. In every folder. |
| `README.md` | This file. |
| **App scripts** | |
| `_build-standalone.sh` | The build steps. Sourced. |
| `build-standalone.sh` | Build the app. Local by default, or `--deployable` for a package to upload. |
| `build-standalone-deploy.sh` | Build, rsync the app to the server, restart PM2. Never touches the database. |
| **DB scripts** | |
| `_migrate.sh` | The migration bundle packaging. Sourced. |
| `migrate-deploy.sh` | Apply Prisma migrations on the server (or `--package` for a manual upload). |

Run each script with `bash scripts/<name>.sh` from anywhere inside its project; it `cd`s to the folder that
contains `scripts/` itself (the app root for app scripts, `packages/db` for db scripts).

## Setup

**The scripts are never edited.** Every project-specific value, secret or not, goes in one gitignored file per
scripts folder, `scripts/.deploy.env`. That is what lets `project-kit update` always replace the scripts (they are
never "modified locally") and ship new fields in `.deploy.env.example`; after an update, compare the example with
your `.deploy.env` for new variables.

1. Install the scripts with the CLI (see above). Every file lands in the folders in the table.
2. Make sure each app's `next.config` has `output: "standalone"`.
3. In **every** scripts folder, create the config file and gitignore it:

   ```bash
   cp scripts/.deploy.env.example scripts/.deploy.env     # run from the folder that contains scripts/
   echo '**/scripts/.deploy.env' >> .gitignore            # once, at the repo root
   ```

   The scripts refuse to run if `.deploy.env` is missing, or exists but isn't gitignored. It is plain bash
   (arrays allowed), and the example documents every variable and its default. Fill in only the sections for the
   scripts in that folder:

   | Variable | Used by | Meaning |
   | --- | --- | --- |
   | `APP_NAME` | app | Name of the app output folder, e.g. `dashboard`. Required. |
   | `REQUIRED_BUILD_ENV` | app | Array of variables, typically every `NEXT_PUBLIC_*`, that must be set in the shell for a deploy build; the build fails if one is missing. Local builds skip the check. Default: none. |
   | `LOCAL_OUTPUT` | app | Where a local build goes. Default `dist/<APP_NAME>`. |
   | `BASE` | app, db | Output folder for `--deployable` / `--package`; a `/mnt/...` path so Windows can reach it, e.g. `/mnt/d/Clients/<client>/<project>/dist`. |
   | `REMOTE` | app, db | `user@host-or-ip`. Required for server scripts. |
   | `SSH_PORT` | app, db | Default `22`. |
   | `KEY` | app, db | Path to your OpenSSH-format private key. Required for server scripts. Convert a PuTTY `.ppk` in PuTTYgen: Conversions -> Export OpenSSH key, then `chmod 600` it. |
   | `PM2_PROCESS` | app | Process name in the PM2 ecosystem config. Required for deploys. |
   | `REMOTE_PATH` | app | App folder on the server. Default `/var/www/<APP_NAME>/`. |
   | `PM2_ECOSYSTEM` | app | Path to the ecosystem file on the server. Default `/root/ecosystem.config.js`; set to `""` for a plain `pm2 restart <name>`. |
   | `PM2_ENVIRONMENT` | app | Ecosystem env block passed as `--env` on restart, e.g. `production` or `staging`. Default `production`; set to `""` to leave `--env` out. Only used with `PM2_ECOSYSTEM`. |
   | `PM2_USE_SUDO` | app | `true` if PM2 runs as root on the server. Default `true`. |
   | `RSYNC_EXCLUDES` | app | Array of server-only paths inside the app folder to keep across deploys, e.g. `("data/")`. Not for uploads: keep `UPLOADS_DIR` outside the app folder (standards §7). |
   | `DB_NAME` | db | Name of the migration folder on the server, e.g. `dashboard-db`. Required. |
   | `PRISMA_DIR` | db | Folder containing `prisma/schema.prisma` + `prisma/migrations`, relative to the folder that contains `scripts/`. Default `"."`, right for a standard project and for `packages/db`. If the schema isn't there the script stops rather than silently skipping migrations. |
   | `REMOTE_DB_PATH` | db | Migration folder on the server. Default `/var/www/<DB_NAME>/`. |
   | `PROD_DATABASE_URL` | db | Production database URL for `migrate-deploy.sh`. |

   Everything else here is safe to commit; `.deploy.env` is the one file that must not be.

4. Add package.json scripts. Standard project:

   ```json
   "build:local": "bash scripts/build-standalone.sh",
   "build:deploy": "bash scripts/build-standalone.sh --deployable",
   "build:deploy:server": "bash scripts/build-standalone-deploy.sh",
   "db:deploy:server": "bash scripts/migrate-deploy.sh"
   ```

   Drop `db:deploy:server` if there is no database. For a dev/staging copy on the same server
   (e.g. `dev.example.com`) add the `--dev` variant, **in the public app only** (never the dashboard or any
   other app: there is no `dev.dashboard.<domain>`); the site URL is baked in at build, so set it in the script:

   ```json
   "build:deploy:dev:server": "NEXT_PUBLIC_SITE_URL=https://dev.example.com bash scripts/build-standalone-deploy.sh --dev"
   ```

   Monorepo: each app's own `package.json` has the app scripts above (without `db:deploy:server`). The root
   proxies them as `build:local:<app>`, `build:deploy:<app>`, `build:deploy:<app>:server`,
   `build:deploy:<app>:dev:server`. `packages/db/package.json` has `"db:deploy:server": "bash scripts/migrate-deploy.sh"`
   and the root proxies it as `db:deploy:server` (e.g. `npm run db:deploy:server -w packages/db`).

## Usage

### Local build

```bash
bash scripts/build-standalone.sh
```

Builds into `LOCAL_OUTPUT` inside the project. Run it with `node <LOCAL_OUTPUT>/server.js`
(monorepo: `<LOCAL_OUTPUT>/apps/<name>/server.js`).

### Deployable package (manual upload)

```bash
bash scripts/build-standalone.sh --deployable
```

Writes to `$BASE/<APP_NAME>`. Upload the folder to the server (it runs with `node server.js`, env from the PM2
ecosystem config). Migrations are not included; for those see `migrate-deploy.sh --package` below.

### Migrate the database

```bash
bash scripts/migrate-deploy.sh             # upload the migrations and run them on the server
bash scripts/migrate-deploy.sh --package   # no server: write the migration folder to $BASE/$DB_NAME
```

Packages `schema.prisma` and `migrations/`, rsyncs them to `REMOTE_DB_PATH` on the server, and runs
`npm install && npx prisma migrate deploy` there. It builds and deploys no app code. **Run it before
deploying a release that has new migrations**, so the database is ready when the new code starts. The
migrations should be backwards compatible with the code that is still running until the app is
restarted. Running it with nothing new to apply is harmless.

- Needs `PROD_DATABASE_URL` in `.deploy.env`. It is sent over SSH stdin for the migrate command
  only; it is never written to the server and doesn't appear in its process list, so no `.env` is
  needed there. The migration folder's `node_modules` is kept between runs.
- `--package` is the manual alternative: upload `$BASE/$DB_NAME`, then on the server
  `cd <db folder> && npm install && DATABASE_URL=... npx prisma migrate deploy`.

### Deploy straight to the server

```bash
bash scripts/build-standalone-deploy.sh             # build, upload, restart
bash scripts/build-standalone-deploy.sh --dev       # deploy to the dev/staging copy
```

Steps: build, rsync the app (`--delete`), restart PM2. The deploy never touches the database
(`--migrate` no longer exists; it fails with a pointer to `migrate-deploy.sh`).

- `--dev` deploys to a staging copy on the same server. **Public apps only**: the one staging site is
  `dev.<publicdomain>`, never `dev.<anything>.<publicdomain>`.
  `-dev` is added to `REMOTE_PATH` and
  `PM2_PROCESS` (`/var/www/site/` becomes `/var/www/site-dev/`, `site` becomes `site-dev`). It doesn't
  know your site URL, so set it in the package.json script (step 7). The dev site shares the
  production database.
- The app folder is mirrored exactly, apart from `RSYNC_EXCLUDES`.

## One-time server setup

```bash
sudo mkdir -p /var/www/<app> /var/www/<db name>      # the db folder is for migrate-deploy.sh (Prisma only)
sudo chown <user>:<user> /var/www/<app> /var/www/<db name>
```

Add the app to the PM2 ecosystem config, `pm2 start` it once, then `pm2 save`. The server
needs Node (via nvm or system) for `npm install` and `prisma migrate deploy`.

For `--dev` (public app only), add `/var/www/<app>-dev`, a `<process>-dev` entry in the PM2 ecosystem config, and an nginx
vhost for `dev.<domain>`.

## What the build does

- Clears `.next/cache` and runs `npm run build`.
- Finds `server.js` in `.next/standalone` (nested under `apps/<name>/` in a monorepo) and
  copies `.next/static` and `public/` beside it, since Next doesn't.
- Deletes `.env*` files from the standalone output so local dev values never ship. Production
  config comes from PM2.
- Copies with `cp -rL` so symlinks (workspace packages, `.next/node_modules`) become real
  files the Windows mount can store.
- Replaces the output folder only after the build succeeds, so a failed build doesn't wipe the
  previous one.
- Migration bundle (`.next/migrate-bundle`): `schema.prisma`, `migrations/`, a deploy-only
  `prisma.config.ts`, and a `package.json` pinning the same `prisma` and `dotenv` versions installed in the project.

## Monorepo notes

Each app has its own scripts folder with its own `.deploy.env` (`APP_NAME`, `PM2_PROCESS`, ...). The db scripts
live once, in `packages/db/scripts`, with `PRISMA_DIR="."`. Add an app with
`npx @kithamm/project-kit add-app-scripts <app>`; `project-kit update` keeps every folder current.
