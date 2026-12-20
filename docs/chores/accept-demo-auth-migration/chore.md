# Accept the demo_auth migration for v0.2.0

Release: v0.2.0 R1

## Why
`scripts/release-check.sh` fails the release on migration `20261218153000_demo_auth` because it contains
`DELETE FROM "User";` and adds `"demoSessionId" TEXT NOT NULL`. Both are intended: every login now belongs to a demo
session, and users from before that (the seeded shared admin) can't have one, so they are removed rather than given a
fake session. The check only passes a destructive migration once it is accepted by name for the release. Without this,
v0.2.0 can't be released.

## Change
Create `docs/releases/v0.2.0/accepted` with one line:
```
migration 20261218153000_demo_auth
```
(`release-check.sh` reads lines of the form `<advisory|migration> <id>` from that file.) Docs only: no code, schema,
dependency or config change. The npm advisory is not listed here, as it was fixed by the effect override.

## Exceptions
none

## Risk
Accepting hides a destructive-migration warning for this release only; the migration itself is unchanged and already
shipped on `dev`. The check is re-run after merge (`bash scripts/release-check.sh`) to confirm the migration is reported
as accepted and nothing else fails.

## Checklist
- [ ] 1. Create `docs/releases/v0.2.0/accepted` containing `migration 20261218153000_demo_auth`
- [ ] 2. Run `bash scripts/release-check.sh` (without `--build`) and confirm the migration shows as accepted
