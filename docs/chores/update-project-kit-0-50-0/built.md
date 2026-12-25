# Built by Kit

## Gate config and formatting (0eafc98)
Drops `--if-present` from the unit and integration test steps in `scripts/pr-gate.config.sh`, so a missing script fails the gate. Sets `STEPS_MAIN` so the release tier runs `STEPS_CHECKS` again against `MAIN_BRANCH` before the release checks, and updates the comment above the steps to match. Also Prettier-only reflows of `lib/auth/client-ip.ts` (`hashIp`) and `__tests__/unit/lib/admin/week.test.ts` (the import), and ticks step 9 in `chore.md`.

Keep as it is: the `--if-present` removal and the `STEPS_MAIN` expansion, as Kit wrote them. The two Prettier reflows stay in this chore, as Kit confirmed; the `hashIp` one is security-sensitive, so reviewers should check it has no behaviour change.
Existing tests changed: none (`week.test.ts` is reflowed only, no assertion changed)
Not done yet: step 10 (changelog, the Verify checks, then `changelog --done`)
