# Next.js conventions

**Always check the installed Next.js docs first.** Next 16 has breaking changes from older versions. Before
writing Next code, read the relevant guide in `node_modules/next/dist/docs/` (in a monorepo, resolve it from
the app folder). Heed deprecation notices. `next dev` writes an `AGENTS.md` block saying the same; keep it.

- **Server Components by default.** Add `"use client"` only to the smallest leaf that needs state, effects or
  browser APIs. Data fetching, auth checks and Prisma access happen on the server. Plain `<form action>` and
  server rendering is the baseline; add client JavaScript only where an interaction needs it.
- **`proxy.ts`, not `middleware.ts`** (Next 16). It runs on Node.js. It is a safety net only (`auth.md`).
- **`output: "standalone"` always.** See `deployment.md`.
- Pages are `async` Server Components calling DAL/query functions directly. Use `Promise.all` for independent
  reads.
- Mutations are Server Actions that refresh what they changed. Prisma reads are not cached unless the code says so, so
  `revalidatePath` is enough for them. For data cached under a tag (`"use cache"` with `cacheTag`, or `fetch` with
  `next.tags`):
  - `updateTag(tag)` in a Server Action, when the user must see their own change: the next read waits for fresh data.
  - `revalidateTag(tag, "max")` where a short delay is fine, and in route handlers, where `updateTag` isn't allowed:
    visitors get the old copy while a new one loads. For a webhook whose change must show at once, pass `{ expire: 0 }`.
  - Never `revalidateTag(tag)` with one argument: it is deprecated and a type error.
- Use `redirect()` after a successful create, **outside** any `try/catch` (it works by throwing).
- Use `next/image` for images, `next/link` for navigation, `next/font` for fonts. Every `<Image>` has a
  meaningful `alt`. The Next image optimizer is **off** (`images.unoptimized: true`, see below): servers are
  small and images are already converted at upload (`uploads.md`), so `<Image>` is used for lazy loading, explicit
  `width`/`height` (no layout shift) and `priority` on the LCP image, not for resizing.
- Static assets live in the **app-root** `public/` folder (not under `src/`).
- Build-time public values (`NEXT_PUBLIC_*`) are baked in at build, so they must be set when building, not
  just on the server. `next build` also reads `.env.local`, so a deploy build run from a dev machine bakes in
  the dev values (or `localhost` with no env file) **silently** unless the shell sets them. List every
  `NEXT_PUBLIC_*` in `REQUIRED_BUILD_ENV` in `scripts/.deploy.env` so a deploy build fails when one is
  missing. A monorepo app can instead set them in its `build:deploy*` scripts, defaulting from one field in
  `package.json`.

## `next.config.ts` baseline

```ts
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
	output: "standalone",
	// MUST match the local dev domain(s) in the Windows hosts file (`environment.md`). Without it Next blocks dev requests.
	allowedDevOrigins: ["<app>.<project>.dev"], // the public app uses "<project>.dev"
	devIndicators: false,
	// Images are converted to WebP and thumbnailed at upload (`uploads.md`). Leaving the optimizer on would re-process
	// them per request on a small self-hosted server.
	images: { unoptimized: true },
	// Monorepo only — every shared package the app imports:
	// transpilePackages: ["@scope/db", "@scope/storage"],
	async headers() {
		return [
			{
				source: "/:path*",
				headers: [
					{ key: "Strict-Transport-Security", value: "max-age=63072000" },
					{ key: "X-Content-Type-Options", value: "nosniff" },
					{ key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
					{ key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
				],
			},
		];
	},
};

export default nextConfig;
```

Add as needed: `experimental.serverActions.bodySizeLimit` for upload actions (`uploads.md`), `redirects()` to keep old URLs working when a route is renamed.

**Security headers**

- Every app sends the four above, from `next.config.ts` only, so they are tested and deployed with the app. Don't repeat
  them in nginx: the browser would get each one twice. The `/uploads/` location is the exception, because nginx answers
  it without the app.
- `Strict-Transport-Security` makes browsers use HTTPS for that hostname for two years. Add `includeSubDomains` only when
  every subdomain has HTTPS, and never `preload` without Kit agreeing: neither can be taken back quickly.
- `frame-ancestors 'none'` stops other sites showing the app in a frame. An app that is meant to be embedded names the
  sites that may (`frame-ancestors 'self' https://example.com`).
- A page with a secret in its URL (a one-time sign-in link) gets `Referrer-Policy: no-referrer` from an entry of its own,
  **after** the general one: the last match wins.
- **A full Content-Security-Policy is a choice for each project**, made in the grill and recorded in `CLAUDE.md`. Next's
  way of doing it, a nonce set in `proxy.ts`, makes every page render on each request, which costs a small server its
  static pages. It is worth it where other people's content is shown, or money or sensitive data handled. Follow
  `node_modules/next/dist/docs/app/guides/content-security-policy.md`.

**Config rules**

- `next.config.ts` may read `process.env` but must fail **soft** (return an empty/default config when unset).
  A build or lint run that never uses a feature must not need its env vars.
- A dynamic, env-derived filesystem path trips Turbopack's file tracing
  (`Dynamic filesystem access causes tracing of the whole project`). Silence it at the one call site with
  `path.join(/* turbopackIgnore: true */ dir, name)`.
- Prisma with the driver adapter needs **no** native engine tracing. Don't add `outputFileTracingIncludes`
  or a `.prisma` copy step. Only add tracing config if a project's own build proves a file is missing, and
  record why in that project's `CLAUDE.md`.

## React rules

- React rules (React 19 + eslint-plugin-react-hooks — these are lint errors, fix don't suppress):
  - Never call `setState` synchronously in a `useEffect` body; only inside callbacks/listeners.
  - Never read or write `ref.current` during render.
  - Detect client mount without a hydration flash using
    `useSyncExternalStore(() => () => {}, () => true, () => false)`.
  - Before adding "remember the last value" state, check whether derived state works.
  - Complete `useEffect`/`useMemo` dependency arrays.
- Every `<button>` and non-native clickable element gets an explicit cursor class: `cursor-pointer` when
  enabled, `cursor-not-allowed` with dimmed styling when disabled.
