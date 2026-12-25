# Environment and local development

## Environment variables

- Two files per app: **`.env.example`** (committed, placeholders and a comment per variable) and
  **`.env.local`** (gitignored, real dev values). Update both whenever a variable is added.
- Read a required variable **at the point of use**, inside the function that needs it, so a build/lint/test
  that never touches that path doesn't need it set — and the first real use fails immediately with a message
  naming the variable.
- Production values are **not** in `.env` files on the server. They come from the PM2 ecosystem config's
  `env_production` block (it is only applied when PM2 is started with `--env production`, so always pass that flag; the deploy script restarts PM2 with `--env production --update-env`). The one-off migration `DATABASE_URL` is
  piped over SSH from the local, gitignored secrets file (`deployment.md`).
- Never commit secrets, and never put real credentials in committed files (ecosystem configs, scripts,
  compose files, docs). Compose files use `${VARS}`.

## Local domain

Projects are opened in the browser on a local domain, not `localhost:3000`:

- Pattern: `<app>.<project>.dev` (`dashboard.acme.dev`, `admin.acme.dev`).
  The project's **public** app (the public-facing site, e.g. `apps/public`) drops the prefix and uses
  `<project>.dev` (`acme.dev`); only one app per project can use the bare domain.
  Add each domain to the **Windows hosts file** pointing at `127.0.0.1`.
- nginx (WSL) reverse-proxies the domain to the dev port, with an mkcert certificate for HTTPS.
- **The domain MUST be listed in `allowedDevOrigins` in `next.config.ts`** — every domain/subdomain used in
  dev, in every app. If you add a domain, add it there; if the hosts file entry changes, change it there.
- Each app has a fixed dev port. A single-app project uses **3000** (`next dev -p 3000`); a monorepo numbers
  its apps from 3000 upward (`3000`, `3001`, `3002`, …) so several can run at once. Use
  `next dev -H 0.0.0.0` when the app must be reachable from outside WSL.
