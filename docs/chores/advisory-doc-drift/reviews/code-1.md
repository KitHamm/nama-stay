Reviewer: code
Reviewed commit: 79fe14b600109ab27cd63289acf07b8637294d10
Scope: full review since 236f0c4af6def99d2885e78858f571324bb278cd
Blocking: 0
Advisory: 0

# Code review: advisory-doc-drift, round 1

## Summary

I reviewed the doc comment change in `lib/auth/client-ip.ts` and the two wording changes the chore names in `docs/data-model.md` and `docs/engineering-conventions.md`. Only the comment changed in `lib/auth/client-ip.ts`, with no code change. All three statements match `lib/dal/studio.ts`, `lib/studio/fill-plan.ts` and step 7 of `docs/deployment.md`, and there are no findings.

## Findings

No findings.

## Against the description

- 1, signed-out timetable sentence in `docs/data-model.md` uses the fill plan's bookings: met.
- 2, Client IP bullet in `docs/engineering-conventions.md` names the nginx `real_ip` step: met.
- 3, `getClientIp` doc comment carries the same pointer and keeps the rest of the comment: met.
- Wording only, no code changes (including the Risk note that only the comment changed in `lib/auth/client-ip.ts`): met.

## Working well

- The `getClientIp` comment names the condition (behind Cloudflare) and where the set-up step is, so anyone changing the per-IP limits will see the dependency.
