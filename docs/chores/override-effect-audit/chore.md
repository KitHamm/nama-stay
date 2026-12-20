# Override effect to clear the audit advisory

Release: v0.2.0 R1

## Why
`npm audit` reports GHSA-7589-6fvf-x4pw (high, ReDoS in `effect` Schema.TemplateLiteral, affects `<=3.22.0`). `effect` is
only reached through `prisma@7.10.1` > `@prisma/config@7.10.1`, which pins `effect@3.20.0` exactly, so a plain install
can't move it. Until it is cleared (or accepted), the v0.2.0 release check fails. `effect` 3.22.1 is the first release
outside the affected range. Prisma stays on 7.x (the only npm-suggested fix is a downgrade to 6.12.0, rejected).

## Change
1. In `package.json`, add a top-level `overrides` block:
   ```json
   "overrides": {
   	"effect": "3.22.1"
   }
   ```
2. Run `npm install` so `package-lock.json` resolves `effect` to 3.22.1.
3. Verify: `npm ls effect` shows only 3.22.1; `npm audit --omit=dev --audit-level=high` exits 0.

No application code changes.

## Exceptions
none (a dependency/overrides change in `package.json` needs no exception).

## Risk
`@prisma/config` is built against `effect@3.20.0`; 3.22.1 is a minor bump within 3.x, so a break is unlikely but possible
in the Prisma CLI (migrate, generate, `prisma.config.ts` loading). The checks (`npm run checks`, integration tests
using the generated client and migrations, the build) exercise this; the builder also runs `npx prisma validate` and
`npx prisma generate`. If Prisma breaks, drop the override and accept the advisory for the release instead.

## Checklist
- [x] 1. Add the `overrides` block to `package.json`
- [x] 2. Run `npm install` and commit the updated `package-lock.json`
- [ ] 3. Verify `npm ls effect`, `npm audit --omit=dev --audit-level=high`, `npx prisma validate` and `npx prisma generate`
