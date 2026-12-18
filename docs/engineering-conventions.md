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
- **Seed:** `prisma/seed.ts` builds its own Prisma client (it runs outside Next, so no `@/` alias).
