# Engineering conventions

Tooling gotchas and decisions, added as they are found.

- **Local domain:** `nama-stay.local`. Add `127.0.0.1 nama-stay.local` to the Windows hosts file, and keep the
  domain in `allowedDevOrigins` in `next.config.ts`.
- **Env file:** `.env.local` rather than `.env`. Compose needs `--env-file .env.local`, and `prisma.config.ts`, the seed
  and the integration test setup load the same file.
- **Postgres ports:** 5448 (dev) and 5449 (test), from the registry in `~/postgres-ports`.
- **create-next-app output:** the generated Turbopack Tailwind loader and `cacheComponents` settings were replaced
  with the standards' `@tailwindcss/postcss` setup and the baseline `next.config.ts`. ESLint is pinned to 9.
- **`deploy/` and Prettier:** `deploy/` is kit-managed and listed in `.prettierignore`; a `project-kit update` that
  rewrites `.prettierignore` needs that line restored.
- **Integration tests:** each Vitest worker gets its own database clone (`nama_stay_w<N>_test`); see
  `__tests__/utils/global-setup.ts`. Needs `postgres_test` running.
- **Seed:** `prisma/seed.ts` builds its own Prisma client (it runs outside Next, so no `@/` alias). It creates no users:
  every login belongs to a demo session.
- **Client IP:** read `X-Real-IP`, else the last `X-Forwarded-For` entry (the one nginx appended), never the first,
  which the client controls. This is correct only with the nginx `real_ip` step for Cloudflare (`docs/deployment.md`
  step 7). Stored only as an HMAC keyed with `AUTH_SECRET` (`lib/auth/client-ip.ts`).
- **Session callback:** lives in `auth.config.ts`, so `proxy.ts` shares it with the app. It needs no database.
- **`TooManyAttempts`:** carries its own `CredentialsSignin` code (`too_many_attempts`), so the action and sign-in page
  can tell a throttled attempt from a wrong password.
- **Studio times:** slots are Europe/London wall-clock times and sessions are stored in UTC. Convert only with
  `lib/dates/london-time.ts` (built on `Intl`, no date library), never with local-time getters.
- **Accessibility check:** `scripts/a11y-server.mjs` recreates `nama_stay_a11y_test` on `postgres_test`, builds and
  serves the app on port 3100. `playwright.config.ts` runs the desktop and 375px projects in Chromium with reduced
  motion. Run `npx playwright install chromium` once per machine.
- **noindex is set in two places:** the root layout's `robots` metadata (HTML pages) and the `X-Robots-Tag` header in
  `next.config.ts` (every response). `app/robots.ts` allows crawling and lists no sitemap, so crawlers can read the
  noindex.
- **Server errors:** `instrumentation.ts` (`onRequestError`) logs every server error with `@kithamm/logger`, with the
  path, route and digest but never headers. The error pages never show the error's message, digest or stack.
- **`SOURCE_CODE_URL`:** read per request by `lib/site/source-code.ts`. The source links (footer, demo notice,
  accessibility statement) render only while it is set to an https URL.
- **Lock order:** every write takes its locks in one order, so none can deadlock: the studio advisory lock (admin edits
  only, `lib/admin/studio-locks.ts`), then session rows by id, then dog rows by id (`lib/bookings/session-locks.ts`).
  Owner cancelling and dog removal lock sessions before dogs for this reason.
- **Anything that frees a spot settles the waitlist:** it calls `settleSession` (or `settleSessions`) inside its
  transaction, after its own change and under the session lock, and sends the returned emails only after the commit
  (`lib/waitlist/send-waitlist-emails.ts`). A refused action still commits any settling, so it sends its emails too.
- **A cancelled session (`cancelledAt`) keeps its bookings:** any new code that counts, lists or changes a session's
  bookings must check it, under the session lock when it writes.
- **Session names:** name a session with `sessionName` (`lib/studio/session-name.ts`), or `shownSessionName` on a page,
  never `classType.name`: a special has its own title. `weeklySlot` can be null (a special), so expect it in every read.
- **Forms with a select, checkbox or radio:** spread `formWithoutReset` (`lib/site/form-without-reset.ts`) on the `<form>`, so a
  refused save doesn't put them back to how they started. Never use `onSubmit` alone: before the page is ready it sends the
  fields in the URL. A form in the server's HTML also copies the submitted values into its state first, as `DogForm` does.
- **Gallery photos:** listed once, in `lib/content/gallery.ts`, for the gallery page and the home strip. Each has a 600x800 webp for
  grids and a 1200x1600 `public/images/gallery/<name>-large.webp`, which loads only in the lightbox. The optimizer is off, so
  make both files by hand.
