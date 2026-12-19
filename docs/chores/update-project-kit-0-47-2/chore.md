# Update project-kit to 0.47.2

## Why
The project is on project-kit 0.47.1. 0.47.2 fixes a contradiction in the code-style standards (§3): the gate stops on
any `eslint-disable`, `@ts-ignore` or `@ts-expect-error` unless the plan's `allowed-changes` lists it, but §3 said
`@ts-expect-error` was fine in tests. Without the update the standards keep contradicting the gate (§14).

## Change
- Run `npx @kithamm/project-kit@0.47.2 update`. It refreshes `docs/project-standards.md` (§3) and `.project-kit.json`
  (version 0.47.2).
- Run `npx @kithamm/project-kit@0.47.2 changelog` and apply the Migrate steps. For 0.47.2 there are none.
- Verify: `grep -c "allowed-changes" docs/project-standards.md` prints 1 or more.
- Run `npx @kithamm/project-kit@0.47.2 changelog --done`, which records the migration in `.project-kit.json`.
- Review `git diff` and keep only kit-managed files from the update (no app code changes).

## Exceptions
none

## Risk
Very low: the changelog entry applies to docs only. If `update` also rewrites a kit-managed template file, the diff
shows it and the checks (lint and types, ui tokens, unit and integration tests) catch anything it breaks.

## Checklist
- [x] 1. Run `npx @kithamm/project-kit@0.47.2 update` and check the diff only touches kit-managed files
- [x] 2. Run `changelog`, apply the Migrate steps (none for 0.47.2), run the Verify grep
- [ ] 3. Run `changelog --done`
