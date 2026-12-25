# Layout: single app

```
<project>/
├── app/                    routes (App Router) — no src/ directory
│   ├── (dashboard)/        route groups for layout/auth boundaries
│   ├── actions/            Server Actions, one file per domain: products.ts, settings.ts (see server.md)
│   ├── api/auth/[...nextauth]/route.ts
│   └── <route>/_components/   components used by one route only
├── components/             shared components
├── lib/
│   ├── dal/                data access layer (auth.md)  — session-gated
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

## Build and deploy scripts

- **Standard project:** everything in `scripts/` (the migration script only if there is a database).
