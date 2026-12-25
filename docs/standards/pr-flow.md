# Pull request flow

Every check runs on the developer's machine, in the local gate. CI runs no lint, types, tests or build: nothing is
built anywhere but locally, so a CI build would not be the artifact that ships, and would only repeat the gate. CI is
one seconds-long job, `Branch Guard`, plus a status workflow for bot PRs.

| Where | What runs | Cost |
| --- | --- | --- |
| Local gate, `scripts/local-pr.sh dev` | lint + types, unit, integration, build (`STEPS_DEV` in `scripts/pr-gate.config.sh`) | free |
| Local gate, `scripts/local-pr.sh main` | lint + types, unit and integration again on `dev` as a whole (a bot's PR or a `--skip-checks` run reaches it unchecked), then `scripts/release-check.sh --build` (hygiene, secrets, env vars, audit, migrations, deploy builds) | free |
| CI, PR into `dev` or `main` | **one** job, `Branch Guard` (`branch-guard.yml`): fails a PR into `main` that does not come from `dev`. No checkout, no install | seconds |
| CI, bot PRs | `pr-guard.yml` posts `local-checks` as success, since nobody runs the gate for a bot | seconds |

The gate pushes the branch and posts a `local-checks` commit status on the pushed SHA, only when every step passed and
nothing changed. Branch protection requires `Branch Guard` **and** `local-checks` on `dev` and `main`
(`docs/branch-protection.md`). A failed local step posts nothing, so no PR can satisfy the rule.

Flow:

1. **Into `dev`:** each feature, fix or chore (`workflow.md`) passes the workflow's gate, then `/kit:create-pr` (the last step of
   `/kit:ship`) runs `scripts/local-pr.sh dev`, which skips the checks the gate already passed on the same code (recorded
   in the item's `checks.json`), runs the rest (usually just the build), pushes the branch and posts `local-checks`,
   and the review bot opens the PR with `PR_REVIEWER` (your login) requested. The workflow's reviewers already ran, so your approval merges it.
   Run `/kit:create-pr` again to push later commits to an open PR.
2. **Into `main`:** type `/kit:release-main`. It checks `dev` is clean and current, then:
   - **Version.** The root `package.json` version is the project's version, set from what merged since the last release
     (any feature makes a minor release, only fixes and chores a patch; a major, such as a redesign or relaunch, only
     with `/kit:release-main --major`). A bump goes in through its own `release/v<version>` PR, which is approved and merged
     automatically. `package.json` keeps `"private": true` so the project can never be published to npm.
   - **Checks.** The main tier (`STEPS_MAIN`): lint, types and tests again on `dev` as a whole, then
     `release-check.sh --build`.
   - **Review.** If the checks pass, a release reviewer on Opus reviews the release as a whole (authorization boundary,
     migrations, config and deploy, features fitting together, doc drift, public exposure, and the project's
     `.claude/release-review-checklist.md`).
   - **Record.** Status, checks, findings and a log go in `docs/releases/v<version>/`, through a PR that is approved and
     merged automatically.
   - **PR.** If nothing blocks, it posts `local-checks`, and the review bot opens the `dev` → `main` PR titled
     `release: v<version>` with you requested as reviewer. No issues are opened.

   Only those two PRs are ever merged without you, and only after a script has proved that the version bump changes
   nothing but version numbers, and the notes nothing outside `docs/releases/`.
3. **When a release is blocked:** each blocking finding (a failed check is one) comes with a `/kit:fix`, `/kit:chore` or
   `/kit:new-feature` command. `/kit:ship` it, test it and `/kit:sign-off` it as usual: nothing is merged for you. Then
   `/kit:release-main` again: it re-reviews only what changed, and moves the version up if a feature has slipped in. A
   risk you decide to ship with (an `npm audit` advisory or a destructive migration) is accepted by name, for that
   release only.
   When it is ready, `/kit:sign-off release` approves the PR, merges it with a merge commit and tags it `v<version>`.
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
