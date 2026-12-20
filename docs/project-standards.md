# Project standards

Instructions for Claude Code (and humans) when starting or working on one of Kit's projects. It defines the
stack, structure and rules every project follows, so all projects line up with each other. Where an existing
project's code differs from this document, this document is the rule.

**How to read the rules**
- **MUST / NEVER** — applies to every project. No exceptions.
- **Default** — what to do unless the project has a documented reason not to.
- **App-specific** — the choice genuinely varies per project (e.g. credentials vs OAuth). Ask if unclear.

**When starting a new project:** read this whole file, then follow the
[New project checklist](#new-project-checklist). Project templates (build/deploy scripts, GitHub workflows,
docker compose, prisma config, nginx vhost, PM2 ecosystem example) live alongside this file in the project-kit `templates/` folder. Copy them,
don't rewrite them.

**Always check the installed Next.js docs first.** Next 16 has breaking changes from older versions. Before
writing Next code, read the relevant guide in `node_modules/next/dist/docs/` (in a monorepo, resolve it from
the app folder). Heed deprecation notices. `next dev` writes an `AGENTS.md` block saying the same; keep it.

---

## 1. Stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 16, App Router, React 19, TypeScript 5 (`strict`) |
| Styling | Tailwind CSS v4 (`@tailwindcss/postcss`), design tokens in `@theme` |
| Auth | NextAuth (Auth.js) **v5 beta** — `next-auth@5.0.0-beta.*`. Provider is app-specific (§6) |
| Database | Postgres + Prisma 7 with the `@prisma/adapter-pg` driver adapter (no Rust engine) |
| Validation | Zod 4 |
| Tests | Vitest 4+ (jsdom for UI, node for server), Testing Library |
| Lint | ESLint 9 flat config, `eslint-config-next` (`core-web-vitals` + `typescript`) |
| Shared helpers | `@kithamm/action-response`, `@kithamm/logger` (private, GitHub Packages) |
| Hosting | Next **standalone** build, PM2, nginx, Ubuntu droplet (DigitalOcean), Postgres on the same box |
| Local dev | Docker Postgres, local `.dev` domain via Windows hosts file, WSL2 |

NEVER suggest Vercel, edge functions, serverless-only features or containers for production. Everything runs
as long-lived Node processes on one droplet.

Projects without a database (e.g. `onesong26`, a static-leaning content site) skip Prisma, NextAuth and the
DAL entirely; everything else here still applies.

---

## 2. Project shapes and layout

Two shapes, plus "no database" as a variant of the first.

### Standard project (one app)

```
<project>/
├── app/                    routes (App Router) — no src/ directory
│   ├── (dashboard)/        route groups for layout/auth boundaries
│   ├── actions/            Server Actions, one file per domain: parks.ts, settings.ts (see §6)
│   ├── api/auth/[...nextauth]/route.ts
│   └── <route>/_components/   components used by one route only
├── components/             shared components
├── lib/
│   ├── dal/                data access layer (§6)  — session-gated
│   ├── queries/            plain Prisma reads, no auth (only if a non-session consumer needs them)
│   ├── prisma.ts           Prisma client singleton
│   └── <domain>/           pure logic, grouped by domain
├── prisma/                 schema.prisma, migrations/, seed.ts
├── generated/client/       generated Prisma client (gitignored; `prisma generate` creates it)
├── prisma.config.ts
├── auth.ts  auth.config.ts  proxy.ts
├── public/
├── scripts/                build-standalone*.sh + helpers (standard project; a monorepo uses apps/<name>/scripts + packages/db/scripts)
├── __tests__/              setup + shared helpers at the top; unit/ and integration/ mirror the source tree
├── docs/
├── next.config.ts  tsconfig.json  eslint.config.mjs  vitest.config.mts
└── CLAUDE.md  AGENTS.md  .env.example  docker-compose.yaml
```

**Projects MUST NOT use a `src/` directory.** `app/`, `lib/`, `components/` and the rest sit at the project (or
app) root, and the path alias is `@/*` → `./*`.

### Monorepo (several apps sharing a database)

npm workspaces. Used when apps share a database/package (`kmt_eco`, `shirleys_holidays`).

```
<repo>/
├── apps/<name>/            each is a full standard-project app (own next.config, proxy, scripts/, __tests__/)
├── packages/
│   ├── db/                 Prisma schema, migrations, generated client, prisma.config.ts, singleton
│   ├── test-utils/         Vitest config + DB reset + factories for integration tests
│   └── <shared>/           storage, email, booking logic … anything two apps both need
├── docker-compose.yaml
└── package.json            "workspaces": ["apps/*", "packages/*"]
```

- Package names are `@<scope>/<name>` (`@kmt/db`, `@sh/db`). `"private": true`, `"main": "./index.ts"`,
  **no build step** — apps consume the TypeScript source directly.
- Every app that imports a package lists it in `dependencies` as `"*"` **and** in `transpilePackages` in its
  `next.config.ts`. Missing the second one fails the build.
- `npm install` runs at the repo root only. There are no per-app `node_modules`.
- **Apps are independent.** An app never imports a screen, action or route from another app. Logic both apps
  need goes into a `packages/*` package, with tests, and is imported by both. Never copy shared logic into
  two apps' folders.
- Each app has its own `scripts/` (build + deploy) and its own PM2 process and nginx server block.
- A Client Component must not import — even transitively — anything that imports the db package: it drags
  `pg` into the browser bundle and the build fails. Keep Prisma-importing helpers in separate files from pure
  helpers, and import row types with `import type`. Packages with both kinds expose pure subpaths
  (`@sh/booking/dates`).
- Migrations are deployed by their own script (`migrate-deploy.sh`, §10), never as part of an app deploy.
- Root scripts proxy to workspaces: `dev:<app>`, `build:local:<app>`, `build:deploy:<app>`,
  `build:deploy:<app>:server`, `build:deploy:<app>:dev:server`, `db:deploy:server`, `checks`, `test`, `test:silent`, `test:integration`, `test:integration:silent`, `studio`, `migrate`, `generate`.

### Naming

- Folders and route segments: `kebab-case`. Route-private folders start with `_` (`_components`).
- React component files: `PascalCase.tsx`, one main component per file, matching the export name.
- Everything else under `lib/`: `kebab-case.ts` (`login-throttle.ts`, `block-schema.ts`).
- Server Action functions end in a verb-first name (`createPark`, `updatePark`, `deleteCaravan`). Where a
  plain function would clash with a DAL function, suffix `Action` (`saveCssAction`).
- Constants: `UPPER_SNAKE_CASE`. Types and components: `PascalCase`. Everything else: `camelCase`.
- Prisma: models `PascalCase`, fields `camelCase`, enums `PascalCase` with `UPPER_SNAKE_CASE` values.

---

## 3. TypeScript and code style

- **NEVER use `any`** — not `: any`, `as any`, `any[]`, `<any>`, or in generics. Use `unknown` and narrow it,
  a proper type, a generic, or `Awaited<ReturnType<typeof fn>>`. The `eslint-config-next/typescript` ruleset
  enforces `no-explicit-any` — never disable it.
- **Don't cast to silence the type checker.** `as never`, `as unknown as X` and non-null `!` assertions are not
  fixes. If a cast is genuinely unavoidable it needs a one-line comment saying why. Two casts are sanctioned:
  `globalThis as unknown as { prisma: PrismaClient }` for the Prisma dev singleton, and the NextAuth Prisma
  adapter cast (comment the library type mismatch). Prisma `Json` columns are **parsed with a Zod schema where
  they are read**, never cast. Caught errors are `unknown`: convert with a shared `toError(error: unknown)`
  helper (`lib/to-error.ts`; in a monorepo, a shared package) that returns the value if it is an `Error` and
  `new Error(String(error))` otherwise — never `error as Error`.
- `strict: true`. No `@ts-ignore`, `@ts-nocheck`. `@ts-expect-error` only with a reason and only in tests.
  **In a workflow item, the gate stops on any suppression** (`eslint-disable`, `@ts-ignore`, `@ts-expect-error`) unless the
  approved plan's `allowed-changes` lists it (§14), so none is added without that approval.
- `eslint-disable` is a last resort, one line at a time, with a reason (`-- why`). Don't disable
  `react-hooks/*` rules — fix the code (§9).
- **Formatting is Prettier, with the project-kit config** (`templates/config/.prettierrc.json`,
  `.prettierignore`, `.editorconfig`): **tab indentation** (width 4), **double quotes**, **semicolons**,
  trailing commas everywhere, arrow parens always, 140 columns. YAML and Markdown use 4 spaces. Imports at the
  top, `@/` alias for anything outside the current folder. Generated files and Prisma schemas are not
  formatted by Prettier (Prisma uses 2 spaces via `prisma format`). Add a `format` script
  (`prettier --write .`) and a `format:check` script (`prettier --check .`).
- Prefer `import type { X }` for type-only imports.
- Derive types from the source of truth rather than redeclaring them: from a query
  (`type Park = Awaited<ReturnType<typeof listParks>>[number]`), from a Zod schema (`z.infer`), from Prisma
  enums. Don't re-export the full Prisma row types for a single call site.
- Validate every external input (form data, search params, request bodies, env) at the boundary, with Zod
  where the shape is non-trivial, then work with typed values. Trim strings, reject empty values before
  coercing (`Number("")` is `0`).
- Comments explain **why**, not what. The existing code comments heavily on non-obvious decisions,
  constraints and bug history — keep doing that, in full sentences, and keep them current. Don't comment
  obvious code.
- Dates: store timestamps in UTC. For wall-clock concepts (check-in 16:00, "today in London"), use one
  shared helper for the conversion and never scatter local-time getters through the code.
- Errors: catch narrowly. Use `isPrismaError(error, "P2002")` (unique) / `"P2003"` (foreign key) to map known
  database errors to user-facing responses; log and return a generic `SERVER` error for anything else.
  Never leak raw error messages to the client.

---

## 4. Next.js conventions

- **Server Components by default.** Add `"use client"` only to the smallest leaf that needs state, effects or
  browser APIs. Data fetching, auth checks and Prisma access happen on the server. Plain `<form action>` and
  server rendering is the baseline; add client JavaScript only where an interaction needs it.
- **`proxy.ts`, not `middleware.ts`** (Next 16). It runs on Node.js. It is a safety net only (§6).
- **`output: "standalone"` always.** See §10.
- Pages are `async` Server Components calling DAL/query functions directly. Use `Promise.all` for independent
  reads.
- Mutations are Server Actions followed by `revalidatePath` (or `revalidateTag`). Use `redirect()` after a
  successful create, **outside** any `try/catch` (it works by throwing).
- Use `next/image` for images, `next/link` for navigation, `next/font` for fonts. Every `<Image>` has a
  meaningful `alt`. The Next image optimizer is **off** (`images.unoptimized: true`, see below): servers are
  small and images are already converted at upload (§7), so `<Image>` is used for lazy loading, explicit
  `width`/`height` (no layout shift) and `priority` on the LCP image, not for resizing.
- Static assets live in the **app-root** `public/` folder (not under `src/`).
- Public, content-led sites (like onesong26) treat **SEO as a first-class concern**: per-page `metadata`
  (unique `title` + `description`, `openGraph`, `twitter`), a `title.template` in the root layout,
  `metadataBase` from `NEXT_PUBLIC_SITE_URL`, `app/sitemap.ts` + `app/robots.ts` (add every new page to the
  sitemap), JSON-LD structured data where it applies, one `<h1>` per page with no skipped heading levels,
  and statically generated pages where possible. Auth-gated apps don't need this.
- Build-time public values (`NEXT_PUBLIC_*`) are baked in at build, so they must be set when building, not
  just on the server. `next build` also reads `.env.local`, so a deploy build run from a dev machine bakes in
  the dev values (or `localhost` with no env file) **silently** unless the shell sets them. List every
  `NEXT_PUBLIC_*` in `REQUIRED_BUILD_ENV` in `scripts/.deploy.env` so a deploy build fails when one is
  missing. A monorepo app can instead set them in its `build:deploy*` scripts, defaulting from one field in
  `package.json`.

### `next.config.ts` baseline

```ts
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
	output: "standalone",
	// MUST match the local dev domain(s) in the Windows hosts file (§8). Without it Next blocks dev requests.
	allowedDevOrigins: ["<app>.<project>.dev"], // the public app uses "<project>.dev"
	devIndicators: false,
	// Images are converted to WebP and thumbnailed at upload (§7). Leaving the optimizer on would re-process
	// them per request on a small self-hosted server.
	images: { unoptimized: true },
	// Monorepo only — every shared package the app imports:
	// transpilePackages: ["@scope/db", "@scope/storage"],
};

export default nextConfig;
```

Add as needed: `experimental.serverActions.bodySizeLimit` for upload actions (§7), `redirects()` to keep old URLs working when a route is renamed.

**Config rules**
- `next.config.ts` may read `process.env` but must fail **soft** (return an empty/default config when unset).
  A build or lint run that never uses a feature must not need its env vars.
- A dynamic, env-derived filesystem path trips Turbopack's file tracing
  (`Dynamic filesystem access causes tracing of the whole project`). Silence it at the one call site with
  `path.join(/* turbopackIgnore: true */ dir, name)`.
- Prisma 7 with the driver adapter needs **no** native engine tracing. Don't add `outputFileTracingIncludes`
  or a `.prisma` copy step. Only add tracing config if a project's own build proves a file is missing, and
  record why in that project's `CLAUDE.md`.

### Installable web apps

**App-specific:** an app meant to live on a phone's home screen (a family app, a field tool) is an installable web
app instead of a native one when quick updates matter more than native features: every deploy reaches every phone the
next time the app opens, with no store review. Decide it in the project grill and record it in `CLAUDE.md`. A normal
site never registers a service worker.

- **Manifest:** `app/manifest.ts` returning `MetadataRoute.Manifest`: `name`, `short_name`, `start_url: "/"`,
  `scope: "/"`, `display: "standalone"`, `theme_color` and `background_color` (the token values: the manifest is the
  one place outside `globals.css` that repeats them, and the `ui tokens` check skips it), and icons at 192 and 512 px
  plus a 512 px `purpose: "maskable"` icon with the logo inside the safe zone. `app/apple-icon.png` (180 px) for iOS.
  Set `appleWebApp` metadata and the `themeColor` viewport export in the root layout.
- **Service worker:** a hand-written `public/sw.js`, no PWA plugin. It caches only what is safe to cache:
  - `/_next/static/*` cache-first: the files are content-hashed and never change
  - page navigations network-first, falling back to a cached `/offline` page that says the app needs a connection
  - nothing else: never server actions, API routes, auth or user data. Stale data is worse than an honest
    "offline" in an app people check for the current state of something
- **Updates reach phones fast:**
  - `next.config.ts` `headers()` serves `/sw.js` with `Cache-Control: no-cache, no-store, must-revalidate` and
    `Content-Type: application/javascript`, so the browser always checks for a new worker
  - register it in production only, from a small client component in the root layout:
    `navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" })`, and call
    `registration.update()` whenever the app comes back to the foreground (`visibilitychange`)
  - a new worker calls `skipWaiting()` and `clients.claim()`; the page listens for `controllerchange` and shows an
    "Updated, tap to reload" banner rather than reloading mid-task
  - the old version's hashed chunks stay in the cache, so an app left open across a deploy keeps working until it
    reloads
- **Push notifications** (only if the description asks for them): standard Web Push with VAPID keys and the
  `web-push` package. Subscriptions are stored per user and device in the database, removed when a send returns 404
  or 410, and sent from a server action or the cron worker (§10), never from the client. VAPID keys are env vars;
  only the public key is `NEXT_PUBLIC_*`. Ask for permission only from a tap on a clear "Turn on alerts" button,
  never on load.
- **iOS Safari:**
  - there is no install prompt: show a one-time hint ("Share, then Add to Home Screen") on iOS when not running
    standalone (`matchMedia("(display-mode: standalone)")`). Android gets a custom install button from
    `beforeinstallprompt`
  - push only works once the app is installed to the home screen (iOS 16.4 and later)
  - the system can clear the app's storage, so nothing the user can't get back lives only on the device
  - `viewport-fit=cover` and `env(safe-area-inset-*)` padding keep the UI clear of the notch and home bar
- **HTTPS everywhere:** service workers and push need it. The local `.dev` domain with mkcert (§8) is enough to
  develop them. Check with Chrome DevTools' Application panel (Manifest, Service workers) and a Lighthouse run before
  the first release.

---

## 5. Data layer (Prisma)

- **Prisma 7.** The database URL is **not** in `schema.prisma`; it lives in `prisma.config.ts` (use the
  project-kit template) and `process.env.DATABASE_URL` at runtime. The client needs a driver adapter.
- Generator: `provider = "prisma-client"` with `output = "../generated/client"` — that is `generated/client`
  at the project root for a standard project, and `packages/db/generated/client` in a monorepo. Never use the
  legacy `prisma-client-js`. The generated folder is gitignored, ignored by ESLint (`generated/**`) and
  Prettier, and recreated by `prisma generate` (run from the `postinstall` script and in CI).
- **One client singleton**, in `lib/prisma.ts` (standard) or `packages/db/index.ts` (monorepo):

  ```ts
  import { PrismaPg } from "@prisma/adapter-pg";
  import { PrismaClient } from "@/generated/client/client";   // monorepo: "./generated/client/client"

  const globalForPrisma = globalThis as unknown as { prisma: PrismaClient };
  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
  export const prisma = globalForPrisma.prisma ?? new PrismaClient({ adapter });
  if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
  ```

  Code imports `prisma` only from the singleton (`@/lib/prisma`, or the db package such as `@sh/db` in a
  monorepo) — never from the generated client or `@prisma/client` directly. The singleton module also
  re-exports the generated enums and an `isPrismaError(error, code)` helper.
- **Never import `prisma` in a Client Component** or in anything a Client Component imports.
- Schema conventions: `id String @id @default(cuid())`, `createdAt DateTime @default(now())`,
  `updatedAt DateTime @updatedAt` where the model changes, `@@index` on columns used in filters, enums for
  closed sets, `onDelete` stated explicitly on relations. Comment *why* a model/field is shaped the way it is.
  Keep a `docs/` data-model note for non-trivial domains and keep `schema.prisma` in line with it.
- Business rules that must hold under concurrency belong in the database (unique indexes, exclusion
  constraints) **and** in a transaction with a lock where check-then-insert is involved, not only in app code.
- Migrations: `prisma migrate dev` locally; commit the `migrations/` folder; production uses
  `prisma migrate deploy` only (via `migrate-deploy.sh` — §10). Never edit an applied
  migration. Seed data lives in `prisma/seed.ts` (run with `tsx`); extend it rather than hand-inserting rows.
- `postinstall` / `generate` script runs `prisma generate`. CI runs it before type checking.
- `Json` columns are typed by a Zod schema at the point of read (§3), not cast.
- Keep reads cheap: `select` only the fields a page needs, and fetch independent data in parallel.

---

## 6. Server Actions, API routes, auth and the DAL

### Server Actions first

**Prefer Server Actions for everything the app's own UI calls: mutations, form submissions and on-demand
reads from a client component (e.g. an availability check).** Use a route handler (`route.ts`) only when
something other than the app's own UI has to call it, or when a GET has a real advantage over an action. The
legitimate route handlers are:

- the NextAuth handler (`app/api/auth/[...nextauth]/route.ts`);
- machine-to-machine endpoints with their own auth (bearer-token ingestion/sync, MCP/OAuth endpoints, a
  cross-app `revalidate` webhook, payment-provider webhooks that need the raw body);
- tiny polling endpoints a client component must fetch (e.g. unread counts);
- a client-side read where a GET genuinely beats an action. The advantages are parallel requests, cancelling
  stale ones with `AbortController`, and HTTP/CDN caching. One client's actions run one at a time, so a read
  that fires rapidly (typeahead, a dragged range) can justify a GET. A deliberate or debounced check does not.

Reads for rendering a page are neither: pages are Server Components that call the DAL directly (§4). If the
input can live in the URL search params, prefer that over either option. A read Server Action follows the same
shape as any other (authorize, validate, work, return an `ActionResponse`).

File uploads are **not** an API-route case — use a Server Action (§7), unless the project's own requirements
(for example upload progress or very large files) call for something different. Record any such exception in
the project's `CLAUDE.md`.

### Shape of a Server Action

Server Actions live in `app/actions/<domain>.ts` (one file per domain). When a domain outgrows one file it
becomes a folder: `app/actions/<domain>/<thing>.ts`. Every file starts with `"use server"` and follows this order:

1. **Authorize** via the DAL — first line, before any Prisma call (§ below).
2. **Validate** input (Zod `safeParse`, or small readers for `FormData`).
3. **Do the work** with Prisma; map known errors; log.
4. **Revalidate** the affected paths; `redirect` if creating.
5. **Return** an `ActionResponse`.

```ts
"use server";

import { revalidatePath } from "next/cache";
import { err, ok, type ActionResponse } from "@kithamm/action-response";
import { createLogger } from "@kithamm/logger";
import { isPrismaError, prisma } from "@/lib/prisma";
import { toError } from "@/lib/to-error";
import { isDalError, requireAdmin } from "@/lib/dal";

const log = createLogger("parkActions");

export async function updatePark(id: string, _prev: ActionResponse | undefined, formData: FormData): Promise<ActionResponse> {
	const admin = await requireAdmin();
	if (isDalError(admin)) return admin;

	const fields = readParkFields(formData);
	if (!fields) {
		log.warn("Rejected park update — invalid fields", { parkId: id });
		return err("Fill in every required field with valid values.", "VALIDATION");
	}

	try {
		await prisma.park.update({ where: { id }, data: fields });
	} catch (error) {
		if (isPrismaError(error, "P2002")) return err("A park with that code already exists.", "CONFLICT");
		log.error("Failed to update park", { parkId: id }, toError(error));
		return err("Something went wrong. Try again.", "SERVER");
	}

	log.info("Updated park", { parkId: id });
	revalidatePath("/parks");
	return ok("Park updated");
}
```

- **Every Server Action returns an `ActionResponse`** (`ok`, `okPayload`, `err`, `errForm` from
  `@kithamm/action-response`). Codes: `NOT_FOUND`, `SERVER` (not `SERVER_ERROR`), `NOT_AUTHORIZED`,
  `VALIDATION`, `CONFLICT`, `FORBIDDEN`, `EXPIRED`. Use `errForm(message, zodError, code)` to map Zod errors
  onto form fields. The only exceptions are functions that aren't really actions or whose return shape is
  fixed by something else (NextAuth callbacks, route handlers).
- Every project with Server Actions uses both `@kithamm/action-response` and `@kithamm/logger`. (A project
  with no Server Actions, such as a content site with no database, doesn't need them.)
- **Every Server Action logs** through `@kithamm/logger`: one module-scoped `createLogger("<module>")` per
  file; `log.info` on success, `log.warn` for expected rejections (validation, not found, conflict),
  `log.error(msg, ctx, error)` for unexpected failures.
- Forms: default to a native `<form action={...}>` with `FormData` and `useActionState` for pending/error
  state. `react-hook-form` + `zodResolver` is acceptable for genuinely complex client-side forms. Never
  reimplement validation only on the client — the action validates regardless.
- Never trust ids or scopes sent by the client. Re-derive ownership from the session inside the action.

### Auth provider is app-specific

Choose per app and record it in the project's `CLAUDE.md`:

| Provider | Used for | Examples |
| --- | --- | --- |
| Credentials (email + password, `bcryptjs`) | Admin-only dashboards | shirleys dashboard |
| OAuth (Google), locked to one allowed email | Single-owner tools | kmt dashboard, training-data-web |
| Magic link (`nodemailer` / `@kmt/email`) | Customer/client portals | shirleys public, kmt client-portal |

Common rules whichever provider is used:
- Auth.js v5: export `{ handlers, auth, signIn, signOut }` from `auth.ts`. Config is `satisfies NextAuthConfig`.
- Split a provider-free `auth.config.ts` (pages, `trustHost: true`, `authorized` callback) from `auth.ts` (which
  adds providers/Prisma/bcrypt), so `proxy.ts` doesn't bundle them. `trustHost: true` because nginx always
  fronts the app.
- Env vars use the v5 names: `AUTH_SECRET`, `AUTH_URL` (prod only), plus provider vars. Auth.js reads them
  automatically — don't pass `secret:` explicitly, and don't use the `NEXTAUTH_*` names.
- Credentials: JWT sessions with a bounded `maxAge`, re-check the account against the database every few
  minutes in the `jwt` callback so a disabled user is cut off, throttle login attempts, always run a bcrypt
  compare against a dummy hash for unknown emails (no timing leak), generic failure messages, and guard the
  post-login `callbackUrl` against open redirects.
- The `jwt` re-check can only refresh its timestamp where the cookie can be saved, and Server Components can't
  save it. Once the interval has passed it effectively runs on every request until a Route Handler, Server
  Action or middleware saves the cookie. That is fine.
- **Enforce login throttling and failure recording in the Credentials `authorize` callback, not in the login
  Server Action.** Auth.js serves `/api/auth/callback/credentials` itself, so a control placed only in the
  action can be bypassed by posting to that endpoint. The action may keep a pre-check for a friendlier
  message, but must not be the only check. Add a test that calls `authorize` directly and shows the throttle
  holds.
- OAuth single-owner apps: reject anyone except the allowed email in the `signIn` callback **and** in the DAL.
- Roles are a field on `User` (`ADMIN`, `CUSTOMER`, …). A capability like "owner of a caravan" is layered on
  top of a user, not a mutually exclusive role.

### The data access layer (DAL) is the authorization boundary

`lib/dal` (or `lib/dal.ts` for a small app; in a monorepo, shared parts go in a `packages/` package) contains
`require*()` helpers — `requireAdmin()`, `requireUser()`, `requireOwner()`, `requireCustomer()` — that call
`auth()` and reject when there is no session or the session lacks the scope (including row-level scope such
as "this owner's caravans only").

- **Every Server Action, page, layout and route handler that reads or mutates protected data calls the DAL
  first.** Not the proxy — the DAL. There are no exceptions, including read-only pages and "harmless" reads.
  Server Actions are addressable by id independent of the page rendering them, so a page-level check never
  protects them.
- DAL files import `"server-only"`. Wrap the session lookup in React `cache()` so repeated calls in one
  request cost one `auth()`.
- Two call shapes, same check underneath:
  - **In Server Actions:** `requireAdmin()` returns a session or an `ActionResponse` error
    (`err("You must be signed in.", "NOT_AUTHORIZED")`), narrowed with `isDalError()` and returned directly.
  - **In pages, layouts and reads:** the helper redirects to sign-in or throws, so the page never renders
    without a session. A protected route group's `layout.tsx` calls it as well, as a belt-and-braces check.
- When both a session-gated surface and a non-session consumer (a bearer-token API, an MCP endpoint) need the
  same reads, keep pure reads in `lib/queries/` (no auth) and wrap them in `lib/dal/` functions that call
  `require*()` first.
- Row-level scope belongs in the DAL too (`where: { ownerId: session.userId }`), so a valid session still
  can't reach another user's rows.

### `proxy.ts` is only the safety net

Keep it: it redirects unauthenticated requests to the sign-in page early and gives defense in depth. But
its matcher has to carve out exceptions, so it must never be the only check.

```ts
import NextAuth from "next-auth";
import { authConfig } from "@/auth.config";

const { auth } = NextAuth(authConfig);   // provider-free instance
export { auth as proxy };

export const config = {
	// Exclude NextAuth's own routes, Next internals, machine-to-machine routes with their own auth,
	// and static files — otherwise next/image's internal fetch of /logo.webp is redirected to the login page.
	matcher: ["/((?!api/auth|_next/static|_next/image|.*\\.(?:ico|png|jpg|jpeg|gif|webp|svg|avif|txt|xml)$).*)"],
};
```

When a route is excluded from the matcher (a bearer-token API), it **must** authenticate itself — use a
`timingSafeEqual` comparison against the secret, validate the body with Zod, cap the body size, and
rate-limit if it's public-facing.

---

## 7. Uploads and media

Media is saved to **local disk on the server and served by nginx** — no object storage, no database blobs.

- Env: `UPLOADS_DIR` (absolute path, **outside** the deploy directory so `rsync --delete` can't wipe it,
  e.g. `/srv/<project>/uploads`) and `UPLOADS_BASE_URL` (public URL nginx serves it under, e.g.
  `https://<host>/uploads`). In dev both point at a folder in the repo (gitignore `uploads/`).
- nginx maps the uploads URL path straight to `UPLOADS_DIR` as static files. In a monorepo, both apps read the
  same folder with no copying.
- Put the logic in a small storage module/package: `saveUpload(file)`, `deleteUpload(name)`,
  `resolveUploadUrl(name)`, a shared `MAX_UPLOAD_BYTES`, and `getStorageConfig()` that reads the env at call
  time and throws a clear message if missing.
- **Validate the bytes, not the client.** Detect the real type with `sharp(...).metadata()` (images) or
  `file-type` (magic bytes) against an allow-list; ignore `File.type` and the supplied filename. Reject
  oversized files.
- Store the file on disk under a generated name (`randomUUID()` + extension) — never the client's filename for
  the stored file or its path.
- Keep a database row per upload (url, **original filename**, mime type, size, dimensions) and reference it by
  id from other models, so deleting can check what's using it. The original filename is saved so the user can
  recognise their file in the UI; it is display-only text — sanitise it before saving, escape it when rendering,
  and never use it for paths or type decisions.
- Upload via a Server Action (always, unless the project later calls for something different), **one file per
  call**, and set
  `experimental.serverActions.bodySizeLimit` in `next.config.ts` **derived from `MAX_UPLOAD_BYTES`** (plus a
  little multipart overhead) so the two limits can't drift.
- Render uploads with `next/image` and the optimizer off (`images.unoptimized: true`, §4), passing the
  `width`/`height` stored on the row. Because `unoptimized` serves the URL as-is, no `images.remotePatterns`,
  `dangerouslyAllowLocalIP` or `NODE_TLS_REJECT_UNAUTHORIZED=0` workaround is needed. Only if a project
  deliberately turns the optimizer on does it need `remotePatterns` built from `UPLOADS_BASE_URL`, and in dev
  only `dangerouslyAllowLocalIP: true` (never in production).
- Authorize upload/delete actions through the DAL like any other protected mutation.

<details>
<summary><strong>Upload types: images and video</strong></summary>

Everything above applies to every type. The folder an upload lands in depends on its detected type (from the
bytes, never the client). `UPLOADS_DIR` is always named `uploads` and is split by type:

```
uploads/
├── images/
│   ├── <uuid>.webp
│   └── thumb/
│       └── <uuid>.webp      same uuid as the image it belongs to
└── videos/
    ├── <uuid>.<ext>
    └── poster/
        └── <uuid>.webp      same uuid as the video it belongs to
```

**Images**
- Detect with `sharp(...).metadata()` and check against the image allow-list **before** converting.
- **Convert on upload.** Resize to a sensible maximum width (never enlarge), apply EXIF rotation, and save as
  **webp** to `uploads/images/<uuid>.webp`. The original is not kept. Then generate a thumbnail with the **same
  uuid and filename** in `uploads/images/thumb/<uuid>.webp`. Both outputs are always `.webp`.
- Skip conversion for types where it loses something: SVG is stored as-is (`<uuid>.svg`, no thumbnail) and
  animated GIF/WebP is either stored as-is or rejected. Record the choice in the project's `CLAUDE.md`.
- Limit sharp's work on small servers: `sharp.concurrency(1)` and process one upload at a time.
- Record url, **thumbnail url**, original filename, mime type (the stored `image/webp`, not the uploaded
  type), size, and `width`/`height` of the stored image on the row. The thumbnail url is nullable (empty for
  SVG) and set only when a thumbnail was generated. Use it for lists and grids, and the full image for detail
  views, always with the stored dimensions.
- `deleteUpload` removes the thumbnail with its image, if there is one. `resolveUploadUrl` resolves both the
  file and its thumbnail (when present).
- Unlike a video poster, a missing thumbnail is not a soft failure: if conversion or thumbnailing fails, the
  upload fails and any files already written are removed.

**Video** — the same rules, plus a poster:
- Detect with `file-type` against a video allow-list (for example mp4, webm, mov), save to `uploads/videos/`.
- Take a poster frame with `ffmpeg` about **one second** into the video and save it as a **webp** in
  `uploads/videos/poster/`, named with the **same uuid** as the video (`<uuid>.webp`). If the video is shorter
  than a second, take the first frame instead.
  ```bash
  ffmpeg -ss 1 -i <video> -frames:v 1 -c:v libwebp <UPLOADS_DIR>/videos/poster/<uuid>.webp
  ```
- `ffmpeg` should be installed on the server and in dev. Call it with `execFile` and an argument array (never
  a shell string), and use the generated paths only, never the client's filename.
- The poster is **optional**. The upload row has a nullable poster url (alongside url, original filename, mime
  type, size), set only when a poster was generated.
- **Poster failure never fails the upload.** If `ffmpeg` is missing, errors, or produces no file, keep the
  saved video, leave the poster url empty, and `log.warn` it. Don't delete the video or reject the upload.
- Where a poster exists, use it as the `<video poster>` so the page shows an image before the video loads.
  Where it doesn't, the UI shows a fallback (for example a play icon on a neutral background) instead.
- `deleteUpload` removes the poster with its video, if there is one. `resolveUploadUrl` resolves both the file and its poster (when present).
- Video files are large: `MAX_UPLOAD_BYTES` (and so `bodySizeLimit` and nginx `client_max_body_size`) must
  allow for them. If that is impractical, record the exception in the project's `CLAUDE.md`.

</details>

---

## 8. Environment and local development

### Environment variables

- Two files per app: **`.env.example`** (committed, placeholders and a comment per variable) and
  **`.env.local`** (gitignored, real dev values). Update both whenever a variable is added.
- Read a required variable **at the point of use**, inside the function that needs it, so a build/lint/test
  that never touches that path doesn't need it set — and the first real use fails immediately with a message
  naming the variable.
- Production values are **not** in `.env` files on the server. They come from the PM2 ecosystem config's
  `env_production` block (it is only applied when PM2 is started with `--env production`, so always pass that flag; the deploy script restarts PM2 with `--env production --update-env`). The one-off migration `DATABASE_URL` is
  piped over SSH from the local, gitignored secrets file (§10).
- Never commit secrets, and never put real credentials in committed files (ecosystem configs, scripts,
  compose files, docs). Compose files use `${VARS}`.

### Local domain

Projects are opened in the browser on a local domain, not `localhost:3000`:

- Pattern: `<app>.<project>.dev` (`dashboard.kitmakesthings.dev`, `training.kitmakesthings.dev`).
  The project's **public** app (the public-facing site, e.g. `apps/public`) drops the prefix and uses
  `<project>.dev` (`onesong.dev`); only one app per project can use the bare domain.
  Add each domain to the **Windows hosts file** pointing at `127.0.0.1`.
- nginx (WSL) reverse-proxies the domain to the dev port, with an mkcert certificate for HTTPS.
- **The domain MUST be listed in `allowedDevOrigins` in `next.config.ts`** — every domain/subdomain used in
  dev, in every app. If you add a domain, add it there; if the hosts file entry changes, change it there.
- Each app has a fixed dev port. A single-app project uses **3000** (`next dev -p 3000`); a monorepo numbers
  its apps from 3000 upward (`3000`, `3001`, `3002`, …) so several can run at once. Use
  `next dev -H 0.0.0.0` when the app must be reachable from outside WSL.

### Database

`docker-compose.yaml` (project-kit template) runs two Postgres 16 containers: `postgres` on `5432` for
development, `postgres_test` for integration tests, each with its own named volume. Variables come from an env
file, including the host ports (`POSTGRES_PORT`, default `5432`; `POSTGRES_TEST_PORT`, default `5433`), so
projects running side by side can use different ones. Never leave the defaults on a project that is not the first:
ports are allocated from the registry file `~/postgres-ports` (see below). Start with `docker compose up -d`. Point `DATABASE_URL`
and `TEST_DATABASE_URL` at the matching ports. Mail is not in the compose file: run one shared Mailpit
outside the project and send to SMTP `localhost:1025`.

**Port registry.** `~/postgres-ports` (outside any repo, on Kit's machine) lists the local Postgres ports every
project uses, one line per project as a pair: `<dev>-<test> = <project>`, for example `5434-35 = shirleys_holidays`
(dev `5434`, test `5435`). When setting up a project with a database: read the file; if the project is already
listed, reuse its ports; otherwise take the next free pair after the highest one listed (the first pair is
`5432-33`), append the line, and set `POSTGRES_PORT` and `POSTGRES_TEST_PORT` in the env file and the matching
`DATABASE_URL` / `TEST_DATABASE_URL` to those ports. If the file does not exist, create it starting at `5432-33`.
Check no other port in the pair is already listening (`ss -ltn`) before using it.

---

## 9. Testing, quality and workflow

### Tests

- **Vitest.** Config files are `.mts` (a plain `.ts` config loads as CommonJS and warns on every run).
- Scripts in every app/package: `test` (`vitest run`), `test:silent` (`vitest run --reporter=dot --silent`),
  `test:integration` (`vitest run -c vitest.integration.config.mts`) and `test:integration:silent` (the same with
  `--reporter=dot --silent`). **The root `package.json` always has all four** (`test`, `test:silent`,
  `test:integration`, `test:integration:silent`), each proxying to the workspaces with `--if-present`. The `:silent`
  variants are the default: CI, the PR gate and Claude run them, and the plain ones are for debugging a failure.
- **Layout:** one `__tests__/` folder at the project (or app/package) root — the double underscore keeps it
  sorted at the top of the folder. Shared setup and helpers (`setup.ts`, mocks, fixtures) sit directly inside
  it; the tests themselves split into `__tests__/unit/` and `__tests__/integration/`, each **mirroring the
  source tree** (`app/actions/parks.ts` → `__tests__/unit/app/actions/parks.test.ts`). Tests are not colocated
  with source. The unit config includes only `__tests__/unit/**` (and `setupFiles: ["./__tests__/setup.ts"]`),
  so `npm test` needs no database.

  ```
  __tests__/
  ├── setup.ts            shared setup (jest-dom matchers, cleanup)
  ├── unit/<mirrors source>
  └── integration/<mirrors source>
  ```
- **Unit tests** mock the edges. Mock a Server Action's dependencies with `vi.hoisted` + `vi.mock`, then
  `await import()` the module under test *after* the mocks:

  ```ts
  const { findUnique } = vi.hoisted(() => ({ findUnique: vi.fn() }));
  vi.mock("@sh/db", () => ({ prisma: { park: { findUnique } } }));
  vi.mock("@kithamm/logger", () => ({ createLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }) }));
  const { updatePark } = await import("@/app/actions/parks");
  ```

- **Integration tests** run real code against the real `postgres_test` database and **never mock the db
  package**. Mock only framework edges: `@/auth` (return a session or `null`), `next/cache`,
  `next/navigation`. A shared `test-utils` package provides: `createIntegrationConfig`, `resetDatabase()`
  (truncate all tables in `beforeEach`), and row factories (`createUser`, `createPark`, …) that fill every
  required column so a test states only what it cares about.
- **Integration tests run in parallel.** Each Vitest worker gets its own clone of the migrated test database, so
  one worker's `resetDatabase()` can't wipe another's rows. Global setup applies migrations once, then creates one
  clone per worker (`<name>_w1_test`, `_w2_test`, ... via `CREATE DATABASE ... TEMPLATE`; the `_test` suffix keeps
  them passing the guard below) and drops them afterwards, along with stale ones from a killed run. A
  `worker-db-setup` file points each worker's `DATABASE_URL` at its own clone. Global setup holds a Postgres
  advisory lock on the base database, so a second run against it fails fast rather than dropping the first run's
  clones. `createIntegrationConfig` sets `maxWorkers: getWorkerCount()`, and that must equal the number of clones
  made. **Worker count is `TEST_WORKERS`, default 2, never more than 8** (a larger value is clamped to 8). Raise it
  for a big suite on a machine with the cores for it (export `TEST_WORKERS=8`, or set it in
  `scripts/pr-gate.config.sh`); each worker costs a database clone and a Postgres connection pool. Tests must
  only assume their own data, and nothing may hard-code the base database URL.

  ```ts
  // test-utils/src/env.ts
  const DEFAULT_WORKERS = 2;
  const MAX_WORKERS = 8;
  export function getWorkerCount(): number {
    const fromEnv = Number(process.env.TEST_WORKERS);
    if (Number.isInteger(fromEnv) && fromEnv > 0) return Math.min(MAX_WORKERS, fromEnv);
    return DEFAULT_WORKERS;
  }
  ```

- The test-DB guard: the database name must end `_test`/`-test` and the host must be local (unless `CI=true`)
  or the run aborts, because tests truncate every table. CI databases must follow the same rule (the workflow
  templates use `ci_test`).
- When `test-utils` is a TypeScript workspace package, Vitest can't load the integration config natively: run
  it with `vitest run --config vitest.integration.config.mts --configLoader runner` (put the flag in the
  `test:integration` script).
- `format:check` runs `prettier --check .`, so everything under `docs/` and the other kit-managed files must be
  listed in `.prettierignore` (the kit's template does this).
- **What requires integration tests:** anything touching bookings/availability/pricing/payments/webhooks,
  expiry, constraints, authorization and row-level scoping. Presentational UI stays unit-tested.
- jsdom doesn't implement `HTMLDialogElement.showModal/close` — mock them in `beforeEach` when rendering modals.
- Every project with a database or auth has Vitest set up. The minimum is a test proving the DAL rejects a
  missing session before any Prisma call; non-trivial logic (calculations, ingestion, parsing) gets unit tests.
- Every new action with logic gets tests in the same change. Auth and the DAL get tests that prove a missing or
  wrong-scope session is rejected **before** any Prisma call.
- **In the feature workflow (§14) the builder never writes tests.** A separate test writer writes them after the
  build, from `description.md` rather than the code, and leaves a test failing when it exposes a real bug. An existing
  test changes only where the approved plan says so; the gate stops on deleted, skipped or focused tests.

### Quality gates

- `checks` script: `next typegen && eslint && npx tsc --noEmit` (lint + types, fails on any error). Monorepo
  root `checks` runs every app's and package's checks (`npm run checks -w apps -w packages --if-present`, or a root script). Run `checks` and `test:silent` before
  finishing work. CI does not run them: the local PR gate does (see "Pull request flow" below). Every workflow sets
  least-privilege `permissions` (top-level `permissions: {}` or `contents: read`) whatever the repo default is, and a
  `timeout-minutes` on every job.
- React rules (React 19 + eslint-plugin-react-hooks — these are lint errors, fix don't suppress):
  - Never call `setState` synchronously in a `useEffect` body; only inside callbacks/listeners.
  - Never read or write `ref.current` during render.
  - Detect client mount without a hydration flash using
    `useSyncExternalStore(() => () => {}, () => true, () => false)`.
  - Before adding "remember the last value" state, check whether derived state works.
  - Complete `useEffect`/`useMemo` dependency arrays.
- Every `<button>` and non-native clickable element gets an explicit cursor class: `cursor-pointer` when
  enabled, `cursor-not-allowed` with dimmed styling when disabled.

### Git workflow

- Branches: `feature/*` (also `fix/*`, `chore/*`, `feat/*`) → pull request into **`dev`** → `main` only takes
  merges from `dev`. Never commit straight to `main` or `dev`. In the feature workflow (§14), `/new-feature` and
  `/fix` create the branch from `dev`.
- Commits use **Conventional Commits with a scope**: `feat(caravans): add pricing periods`,
  `fix(dashboard): stack filters on mobile`, `refactor(packages): …`, `docs: …`, `chore(deps): …`,
  `test(…)`, `style(ui): …`. Imperative, lower-case, no trailing period.
- Pull requests are opened by the workflow (§14): `/create-pr` into `dev`, `/release-main` into `main`. Never a bare
  `gh pr create`.
- Update docs in the same PR as the work. Anything deliberately deferred is recorded, never silently dropped: in the
  workflow, review advisories go to the feature's `advisory` issue and later work to `docs/feature-list.md`;
  outside it, a GitHub issue. `docs/project-tracker.md` is generated by the workflow and gitignored: never edit it.
- `scripts/` is committed; only `scripts/.deploy.env` is ignored (§10) — via `**/scripts/.deploy.env`, because a pattern containing a
  slash is anchored to the `.gitignore` location and would miss `apps/<app>/scripts/` in a monorepo.
- `.claude/` tracks `settings.json`, `release-review-checklist.md`, **`reviews/`**
  (`/pr-review` files for work outside the workflow) and **`standards-checks/`** (`/standards-check` reports, an audit
  trail of compliance over time). Everything else in `.claude/` (such as `settings.local.json`) is ignored. Workflow
  reviews are not in `.claude/`: they are committed with their feature, fix or chore in `docs/`.
- The `kit` plugin is installed at user scope, never enabled by a project: no `enabledPlugins` or
  `extraKnownMarketplaces` entry for it belongs here.
- Baseline `.gitignore` entries:

  ```gitignore
  .env*
  !.env.example
  uploads/
  dist/
  generated/
  *.tsbuildinfo
  next-env.d.ts
  **/scripts/.deploy.env
  ecosystem.config.js
  .claude/*
  !.claude/settings.json
  !.claude/release-review-checklist.md
  !.claude/reviews/
  !.claude/standards-checks/
  docs/project-tracker.md
  ```

### Pull request flow

Every check runs on the developer's machine, in the local gate. CI runs no lint, types, tests or build: nothing is
built anywhere but locally, so a CI build would not be the artifact that ships, and would only repeat the gate. CI is
one seconds-long job, `Branch Guard`, plus a status workflow for bot PRs.

| Where | What runs | Cost |
| --- | --- | --- |
| Local gate, `scripts/local-pr.sh dev` | lint + types, unit, integration, build (`STEPS_DEV` in `scripts/pr-gate.config.sh`) | free |
| Local gate, `scripts/local-pr.sh main` | `scripts/release-check.sh --build` (hygiene, secrets, env vars, audit, migrations, deploy builds); lint and tests are not repeated, since every commit on `dev` already passed the dev tier | free |
| CI, PR into `dev` or `main` | **one** job, `Branch Guard` (`branch-guard.yml`): fails a PR into `main` that does not come from `dev`. No checkout, no install | seconds |
| CI, bot PRs | `pr-guard.yml` posts `local-checks` as success, since nobody runs the gate for a bot | seconds |

The gate pushes the branch and posts a `local-checks` commit status on the pushed SHA, only when every step passed and
nothing changed. Branch protection requires `Branch Guard` **and** `local-checks` on `dev` and `main`
(`docs/branch-protection.md`). A failed local step posts nothing, so no PR can satisfy the rule.

Flow:

1. **Into `dev`:** each feature, fix or chore (§14) passes the workflow's gate, then `/create-pr` (the last step of
   `/ship`) runs `scripts/local-pr.sh dev`, which skips the checks the gate already passed on the same code (recorded
   in the item's `checks.json`), runs the rest (usually just the build), pushes the branch and posts `local-checks`,
   and the review bot opens the PR with `PR_REVIEWER` (your login) requested. The workflow's reviewers already ran, so your approval merges it.
   Run `/create-pr` again to push later commits to an open PR.
2. **Into `main`:** type `/release-main`. It checks `dev` is clean and current, then:
   - **Version.** The root `package.json` version is the project's version, set from what merged since the last release
     (any feature makes a minor release, only fixes and chores a patch; a major, such as a redesign or relaunch, only
     with `/release-main --major`). A bump goes in through its own `release/v<version>` PR, which is approved and merged
     automatically. `package.json` keeps `"private": true` so the project can never be published to npm.
   - **Checks.** The main tier (`STEPS_MAIN`): `release-check.sh --build`.
   - **Review.** If the checks pass, a release reviewer on Opus reviews the release as a whole (authorization boundary,
     migrations, config and deploy, features fitting together, doc drift, public exposure, and the project's
     `.claude/release-review-checklist.md`).
   - **Record.** Status, checks, findings and a log go in `docs/releases/v<version>/`, through a PR that is approved and
     merged automatically.
   - **PR.** If nothing blocks, it posts `local-checks`, and the review bot opens the `dev` → `main` PR titled
     `release: v<version>` with you requested as reviewer. No issues are opened.

   Only those two PRs are ever merged without you, and only after a script has proved that the version bump changes
   nothing but version numbers, and the notes nothing outside `docs/releases/`.
3. **When a release is blocked:** each blocking finding (a failed check is one) comes with a `/fix`, `/chore` or
   `/new-feature` command. `/ship` it, test it and `/sign-off` it as usual: nothing is merged for you. Then
   `/release-main` again: it re-reviews only what changed, and moves the version up if a feature has slipped in. A
   risk you decide to ship with (an `npm audit` advisory or a destructive migration) is accepted by name, for that
   release only.
   When it is ready, `/sign-off release` approves the PR, merges it with a merge commit and tags it `v<version>`.
   Deploying is a separate step.
4. `main` accepts PRs from `dev` only, merged with a **merge commit** (the ruleset allows nothing else). No back-merge
   afterwards: the gate accepts a `main` that is ahead of `dev` only by release merge commits.

Rules that make it work:

- The gate rejects a dirty tree and a branch that lacks `origin/<target>`, so what it tests is what is pushed and merged.
- Any new commit, including GitHub's "Update branch" button, needs the gate again: the status is per SHA.
- Do not add `paths-ignore` to `branch-guard.yml`: a required check that never reports blocks the merge.
- Bot PRs (Dependabot) get `local-checks` from `pr-guard.yml`; `Branch Guard` still runs on them.
- The status is honor-system: it stops you forgetting the gate, not faking it. With no CI checks, nothing independent
  verifies it. That is an accepted trade-off for a small team; treat a faked status as a process failure.

---

## 10. Build and deployment

### Builds are standalone, always

`output: "standalone"`. The scripts in the project-kit `templates/scripts/` folder do the work. Install them with
`project-kit init` (or `add app-scripts` / `db-scripts` / `add-app-scripts <app>`); see the README that lands beside them. **The scripts are never edited**: all config, secret or not, goes in the
gitignored `.deploy.env` beside them, so `project-kit update` can always replace the scripts. Where they go:

- **Standard project:** everything in `scripts/` (the migration script only if there is a database).
- **Monorepo:** the build/deploy scripts in `apps/<name>/scripts/` for each app, and the migration script **once**, in
  `packages/db/scripts/`. App folders never contain `migrate-deploy.sh`, so there is one unambiguous place to migrate from.

| Command | Result |
| --- | --- |
| `npm run build:local` (`build-standalone.sh`) | Standalone build in `dist/<app>/` for running locally. |
| `npm run build:deploy` (`build-standalone.sh --deployable`) | Build in `$BASE/<app>` (a `/mnt/…` Windows path) for manual upload. No migrations. |
| `npm run build:deploy:server` (`build-standalone-deploy.sh`) | Build, `rsync --delete` to the server, restart PM2. |
| `npm run db:deploy:server` (`migrate-deploy.sh`) | Upload the migration bundle and run `prisma migrate deploy` on the server. No app build or restart. Prisma projects only; in a monorepo it runs in `packages/db` (`--package` writes `$BASE/<db>` for a manual upload instead). |
| `npm run build:deploy:dev:server` (`… --dev`) | Same as `build:deploy:server`, but to the staging copy (`dev.<domain>`): `-dev` is added to the remote folder and PM2 process name. Set the dev site URL in the script. Shares the production database. **Public apps only** (see below). |

- **Staging (`--dev`, `build:deploy:dev:server`) and the `dev.` subdomain apply ONLY to the public app.** A project
  has at most one staging site, `dev.<publicdomain>` (`dev.onesong.com`), for its public-facing app. There is never
  a `dev.dashboard.<publicdomain>`, `dev.<anything>.<publicdomain>` or a staging copy of any other app (dashboard,
  admin, API...). Only the public app's `package.json` gets a `build:deploy:dev:server` script; every other app
  has `build:deploy:server` alone. This is separate from the local domain (`<app>.<project>.dev`, §8), which is a
  hosts-file name for local development, not a deployed site.
- The scripts copy `.next/static` and `public/` into the standalone folder, strip `.env*`, copy with `cp -rL`
  (symlinks; the Windows mount can't store them), and find `server.js` wherever it's nested (monorepo).
- `PRISMA_DIR` defaults to `"."` (the folder that contains `scripts/` and `prisma/`), for a standard project and
  for `packages/db` alike.
- Every project-specific value (`APP_NAME`, `PM2_PROCESS`, `REQUIRED_BUILD_ENV`, `BASE`, `REMOTE`, `SSH_PORT`, `KEY`,
  `DB_NAME`, `PROD_DATABASE_URL`, ...) lives in a `.deploy.env` beside each scripts folder, which **must be
  gitignored**; the scripts refuse to run otherwise. Everything else in `scripts/` is safe to commit, and
  `.deploy.env.example` documents every variable.
- Release order with a migration: run `db:deploy:server` first, then deploy the app. The app deploy never touches the database.
- Migrations are a separate concern from app builds: the migration bundle is `schema.prisma` + `migrations/` +
  a deploy-only `prisma.config.ts` + a `package.json` pinning the same `prisma`/`dotenv` versions. The server
  needs no source checkout.

### The server

- One DigitalOcean Ubuntu droplet. nginx terminates TLS and reverse-proxies each hostname to its app's port
  (one `server_name` block per app). Postgres runs on the same box and is **not** exposed externally.
- Each app is its own PM2 process running `node server.js` (monorepo: `apps/<name>/server.js`), configured in
  the PM2 ecosystem file (`cwd`, `script: "server.js"`, `NODE_ENV=production`, `HOSTNAME=127.0.0.1`, `PORT`,
  and all app env vars in `env_production`; the ecosystem must always be started with `--env production`). The standalone server binds to `HOSTNAME`, not `HOST`. Run
  `pm2 save` and `pm2 startup` so processes survive a reboot. Every app deploys independently. See
  `templates/config/ecosystem.config.example.js` for the entry to copy into the server's file.
- nginx: one vhost file per hostname in `/etc/nginx/sites-available/`, HTTP only (certbot adds SSL and the
  HTTP -> HTTPS redirect). On the main public domain `www.<host>` always 301-redirects to the bare `<host>` and certbot is run with both
  names; subdomain apps delete the `www` block. It proxies `/` to the app's `127.0.0.1:<PORT>`, serves `/uploads/` straight from `UPLOADS_DIR` with
  `alias`, and sets `client_max_body_size` to at least the upload limit plus overhead (nginx's 1 MB default
  silently rejects uploads). See `templates/config/nginx-vhost.conf`.
- App files: `/var/www/<app>/`. Migration bundle: `/var/www/<app>-db/` (or `/opt/<project>/db/`). Uploads:
  **outside** both, e.g. `/srv/<project>/uploads`. `rsync --delete` wipes anything in the app directory that
  isn't in the build, so nothing that must survive a deploy may live there.
- What the hosting means for code:
  - No platform scheduler. Periodic work (expiring holds, reminders, polling) runs from system `cron` calling
    an authenticated route, or a small PM2-managed worker — never an in-process timer (it runs once per
    instance and dies on restart). Correctness must not depend on the schedule firing.
  - In-memory caches and rate limiters are per-process. That's fine on one PM2 instance; if clustered, shared
    state moves to Postgres.
  - Webhooks needing a raw body (Stripe) need a route nginx passes through unmodified.
  - Logs go to stdout/stderr and are read with `pm2 logs`. `@kithamm/logger` stays console-only.
  - PDFs and other generated files must be produced by plain Node libraries, not a headless browser.
- The PM2 ecosystem file holds production credentials and lives **only on the server**. NEVER add an
  ecosystem config (`ecosystem.config.js` or similar) to a repository, and keep it gitignored.

### GitHub Packages (`@kithamm/*`)

Root `.npmrc` (committed; no literal credentials in the repo):

```
@kithamm:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${NODE_AUTH_TOKEN}
```

The token comes from the `NODE_AUTH_TOKEN` environment variable, which must be set for installs to work. Locally,
put a classic PAT with `read:packages` in a gitignored `.env` and load it with `set -a; source .env; set +a`. CI
uses the `GH_PACKAGES_TOKEN` secret as `NODE_AUTH_TOKEN` (the workflow templates already do this). Release changes
to these packages from their own repos, then bump the version range here.

### Updating project-kit templates

`npx @kithamm/project-kit@latest update` refreshes template files (always write `@latest`: a bare `npx` can reuse an older cached copy), but some releases also need edits in the project's own
files (package.json scripts, `.gitignore`, server config). Those are listed as **Migrate** steps in
`docs/project-kit-changelog.md`. After every update, run `npx @kithamm/project-kit@latest changelog`: it prints only the
entries not yet applied (for templates this project uses). Apply each step, run its **Verify** check, then run
`npx @kithamm/project-kit@latest changelog --done`. Agents: use `/project-kit-update`, which does all of this, and never edit
`.project-kit.json` by hand.

---

## 11. UI conventions

- Tailwind v4 with design tokens in `@theme` in `globals.css` (`--color-brand`, `--color-ink`, …). Use token
  utility classes. No hex literals and no inline `style` attributes in components.
- The PR gate's `ui tokens` step (`scripts/check-ui-tokens.mjs`) fails on colour literals, inline styles and
  arbitrary Tailwind values (`w-[37px]`, `text-[#333]`) in lines added since `dev`; existing code isn't checked. A line
  that genuinely needs one carries the comment `ui-tokens-allow`; in the workflow that counts as a suppression and
  needs an approved exception. OG images, emails and tests are skipped.
- Use the real logo from `public/` via `next/image` — never an initials/text placeholder. If an asset is
  missing, ask for it.
- Design files (mockups, `.html`, exported designs) are **specifications, never code to copy**. Rebuild each
  screen as React + Tailwind against the tokens, with behaviour in tested TypeScript.
- Claude Design exports go in `docs/design/source/` as the exported `.html` files, as many as there are.
  `/new-feature` (and `/new-project`) unpacks them with the kit's `design-extract.sh` into `docs/design/<design>/`:
  one small file per screen, `tokens.md` (every colour, font, size and radius, by use) and `index.md`. Agents read
  those, never the source, which is mostly embedded fonts and runtime. A feature's `description.md` names the screens
  it builds under Design, or `None` with the existing screens it follows; most screens after the first few need no
  design. The first designed feature turns `tokens.md` into the `@theme` tokens, named by role, and from then on the
  built app, not the design, is the reference.
- Dashboards are **mobile-first usable**: every screen works at 375px (drawer nav below `lg`, tables become
  cards, modals become sheets). Shared UI kit components carry that behaviour so screens don't re-solve it.
- Admin dashboards stay minimal: no explanatory "what is this" copy. Public/customer-facing pages do explain.
- Shared UI kit components (`Button`, `Input`, `Field`, `Card`, `Modal`, `DataTable`, `Badge`, `AlertBanner`)
  live in one place; reuse and extend them rather than writing per-screen variants.
- Accessibility: semantic HTML, labelled inputs, alt text, visible focus, keyboard-operable controls; native
  `<dialog>` for modals.

---

## 12. Documentation in each project

- **`CLAUDE.md`** at the root: what the project is, tech stack, project state, commands, conventions that are
  specific to the project, and links into `docs/`. It starts with `@AGENTS.md` (the Next.js block written by
  `next dev`). In a monorepo each app may have its own `CLAUDE.md` with `@AGENTS.md`.
- **Monorepo split.** The root `CLAUDE.md` holds what is shared: the repo layout, shared commands, conventions
  and approved exceptions that apply to every app. An app's `CLAUDE.md` holds only what is specific to that app
  (its auth, routes, env vars, deploy target) and does not repeat the root. `packages/db` gets its own
  `CLAUDE.md` only if it has rules that aren't obvious from the schema (migration workflow, naming, who may
  change what). Claude loads the root file plus the nearest app file, so keep each short.
- Reference this standards file from the project's `CLAUDE.md`, and record project-specific decisions there
  (auth provider, any approved exception to these rules).
- **`docs/`** holds: a `README.md` index, `engineering-conventions.md` (tooling gotchas and decisions as they
  are found), `deployment.md` (what the hosting means for code), and for larger builds a data-model doc. Update them
  in the same change as the code.
- Projects using the feature workflow (§14) also have `docs/project-description.md`, `docs/feature-list.md` and
  `docs/designer-prompt.md`, a folder per feature in `docs/features/` and per fix in `docs/fixes/`, and the generated,
  gitignored `docs/project-tracker.md`.
- `README.md` is the project's front page: what it is, its stack, running it locally, the plan (MVP, v1, v2), a project
  tracker table and the project's token usage and cost. `/write-readme` writes it, and `/create-pr` refreshes the
  sections between its `<!-- kit:... -->` markers, so don't edit those by hand; everything else in it is yours.
- `.env.example` is documentation too — keep it complete.

---

## 13. New project checklist

Do these in order. Ask the user only for the choices marked ▶. With the `kit` plugin, `/new-project` asks the ▶
choices as part of its project grill, writes `docs/project-description.md`, `docs/feature-list.md` and
`docs/designer-prompt.md`, runs the kit's init, and can then run steps 2 to 12.

1. ▶ Confirm: project name; standard or monorepo; has a database?; auth provider (credentials / Google /
   magic link / none); has media uploads?; installable web app?; local domain and dev port; server hostname(s).
2. `npx create-next-app` (TypeScript, App Router, Tailwind, ESLint, **no `src/`**, `@/*` alias). Use the latest
   Next 16. Read `node_modules/next/dist/docs/` for anything unfamiliar.
3. `next.config.ts` per §4: `output: "standalone"`, `allowedDevOrigins: ["<local domain>"]`,
   `devIndicators: false`. Add the domain to the Windows hosts file note in `docs/` / `CLAUDE.md`.
4. `tsconfig.json` `strict: true`; ensure ESLint extends `core-web-vitals` + `typescript`. Add `checks`,
   `test`, `test:silent`, `test:integration`, `test:integration:silent` scripts (§9). Copy `templates/config/.prettierrc.json`, `.prettierignore` and
   `.editorconfig`, install `prettier` as a devDependency, and add `format` / `format:check` scripts.
5. `.gitignore`: the baseline block in §9 (env files, `uploads/`, `dist/`, `generated/`, the deploy secrets file,
   `ecosystem.config.js`, `.claude/` except `settings.json`, `release-review-checklist.md`, reviews and
   standards-checks, and the workflow's generated `docs/project-tracker.md`).
6. **If a database:** copy `templates/docker/docker-compose.yaml`; copy `templates/config/prisma.config.ts`;
   install `prisma`, `@prisma/client`, `@prisma/adapter-pg`, `pg`, `dotenv`; create the schema (generator
   `prisma-client`, output `../generated/client`), the client singleton, first migration, and `seed.ts`; add
   `"postinstall": "prisma generate"` and `generated/**` to the ESLint ignores. Monorepo: do this in
   `packages/db`. Allocate the local Postgres ports from `~/postgres-ports` (§8 "Port registry"): add the project
   and its new dev/test pair to that file, and use those ports for `POSTGRES_PORT` / `POSTGRES_TEST_PORT` and both
   database URLs in `.env.example` and `.env.local`, not the compose defaults.
7. **If auth:** `next-auth@beta`, `auth.ts` + `auth.config.ts`, the `[...nextauth]` route, `proxy.ts` with the
   static-file matcher exclusions, and `lib/dal` with `requireAdmin`/`requireUser` (§6). Add a test that an
   unauthenticated call is rejected.
8. Install `@kithamm/action-response` and `@kithamm/logger` (any project with Server Actions); add the root
   `.npmrc`; add `lib/to-error.ts`.
9. Tests: Vitest + Testing Library + jsdom; `vitest.config.mts`; `__tests__/` with `setup.ts` and a `unit/`
   mirror. With a database, add the integration config and `test-utils`.
10. Run `project-kit init` (or `add app-scripts`, `add db-scripts`, `add-app-scripts <app>`), create
    `.deploy.env` from the example in each scripts folder and fill it in (never edit the scripts), add the
    package.json scripts (see the scripts README).
11. Install the PR gate (`project-kit add pr-gate`, which also installs the `Branch Guard` and `PR Guard` workflows), fill
    in `scripts/pr-gate.config.sh` (with `PR_REVIEWER` set to your own GitHub login), and apply the rulesets
    (`bash scripts/apply-rulesets.sh`, see `docs/branch-protection.md`).
12. `.env.example` + `.env.local`. Write `CLAUDE.md` (with `@AGENTS.md`), `docs/README.md`,
    `docs/engineering-conventions.md`, `docs/deployment.md`.
13. Server (tell the user, don't do it): create `/var/www/<app>`; add the PM2 entry
    (`templates/config/ecosystem.config.example.js`) to the server's ecosystem file; add the nginx vhost
    (`templates/config/nginx-vhost.conf`) and run certbot for TLS (`-d <host> -d www.<host>` on the main domain, `-d <host>` for subdomain apps); create the Postgres role and database; create
    the uploads directory and keep its nginx `/uploads/` location if uploads are used.
14. Branches `main` and `dev` exist.
15. **If an installable web app** (§4): the manifest, icons, `public/sw.js`, its `headers()` entry, the registration
    component and the `/offline` page, before the first feature.

---

## 14. Feature workflow

Features and fixes are built through the feature workflow in the `kit` plugin. The plugin's scripts and their README
define the mechanics; these are the rules a project follows.

- **One item per branch.** `/new-feature` grills Kit one question at a time and writes the agreed
  `docs/features/<name>/description.md`; `/write-spec` writes the plan; nothing is built until Kit types
  `/approve-plan`. `/fix` is the path for small changes (no schema, dependency, route, auth, payment, personal data,
  upload or config changes), and agreeing its `fix.md` is the approval; `/fix #12` (and `/new-feature #12`, `/chore #12`) starts
  from a GitHub issue, and `/sign-off` closes the issue when it merges the work into `dev`. An advisory issue is never
  one piece of work: the command lists its numbered findings and Kit picks which to do (`/fix #12 2 5`) or closes the
  issue to leave the rest; `/sign-off` ticks the findings done and closes the issue when none are left. Work from an
  advisory issue opens no new advisory issue: its own advisories go in its PR description. `/chore` is for dependencies, tooling, config and docs: its exceptions to the gate are agreed up front
  and approved with `/approve-plan`.
- **Separate roles, separate agents.** The spec writer (Opus) plans, the builder (Haiku, Opus when escalated)
  builds, the test writer (Sonnet) writes tests from the description, and the reviewers (code quality, security,
  UX, UI design, SEO) only report. Each may change only its own files; a hook enforces it. Those models are the
  defaults: Kit can change each agent's model and effort for every project in `~/.config/kit/models.json`.
- **The gate decides.** `/gate` runs the feature's checks, which are the labels of `STEPS_CHECKS` in
  `scripts/pr-gate.config.sh`, then the reviewers due. Scripts record the results in `checks.json` and
  `reviewers.json`; nobody edits them. A review fails only on blocking findings, and each must name the standard,
  requirement or concrete failure behind it. Advisories never block.
- **Fail limits.** Three fails in a row on one check or reviewer hands it to Opus; four stops the workflow until Kit
  looks into it and resets `failStreak` by hand.
- **The gate can't be weakened.** Removing a check or reviewer, changing lint, TypeScript, test or formatter config
  or the check scripts, deleting or skipping tests, or adding `eslint-disable`, `@ts-ignore`, `@ts-expect-error`,
  `@ts-nocheck` or `ui-tokens-allow` stops the gate, unless the approved plan's `allowed-changes` lists the
  exception. Fixes can have no exceptions.
- **Shipping.** `/ship` runs whatever comes next until Kit is needed; `/create-pr` gathers the advisories into one
  `advisory` issue, saves the item's token usage and estimated cost in its `usage.md`, refreshes the README's plan, tracker and
  project-wide usage (`/write-readme`, committed into the same PR), and has the review bot open the PR
  into `dev`.
- **Kit's review.** Kit tests the PR, then runs one of two commands. `/sign-off` approves it as Kit and asks, each
  separately, whether to merge it (merge commit), delete the remote branch and delete the local branch; merging
  closes the item's issue. `/request-changes "<what needs changing>"` records the requests as a round in the item's
  `feedback.md`, posts them as Kit's "request changes" review, and `/ship` builds them on the same branch and PR, with
  tests and the gate run again. A request that changes a feature's plan goes through the spec writer and
  `/approve-plan` first, still on that branch. Changes Kit asks for are never a new `/fix` or `/chore`. `/release-main` releases
  `dev` into `main` and `/sign-off release` merges and tags it (see "Pull request flow" in §9).
- **Records.** `log.md` holds decisions, deviations and one-line notes on failures and fixes, nothing more. Reviews
  stay in the feature's `reviews/` folder. `docs/project-tracker.md` is generated from every unmerged branch.
