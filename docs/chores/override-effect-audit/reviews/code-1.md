Reviewer: code
Reviewed commit: a2092018d1a9da4f6a0931e308eb6d8a09efaa8e
Scope: full review since 5abf07abab2480a71a9f61837cadef9f3e545d7e
Blocking: 0
Advisory: 0

# Code review: override-effect-audit, round 1

## Summary

Reviewed the `package.json` change (a new top-level `overrides` block pinning `effect` to 3.22.1) and the matching `package-lock.json` entry. The diff is exactly what `chore.md` asks for, and the lockfile resolves `effect` to 3.22.1 with a registry URL and integrity hash. I found no problems.

## Findings

No findings.

## Against the description

- Add `overrides` block with `effect: 3.22.1` to `package.json`: met.
- `package-lock.json` resolves `effect` to 3.22.1: met.
- Verification (`npm ls`, `npm audit`, prisma validate and generate): the commit log records these as done. I did not run them, as the gate did.
- No application code changes: met. Only `package.json` and the lockfile changed outside `docs/`.

## Working well

- The override is an exact pin, so it can't drift. The change is minimal, with no app code touched.
