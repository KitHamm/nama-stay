# Branch protection

How `dev` and `main` are protected, and why the rules look the way they do. The flow itself (local gate, what CI runs)
is in `docs/project-standards.md`, "Pull request flow".

## What is required

| Branch | Pull request | Reviews | Required checks |
| --- | --- | --- | --- |
| `dev` | yes | 1 (the review bot, or a teammate) | `Branch Guard`, `local-checks` |
| `main` | yes, from `dev` only, merge commit only | 1 (the review bot, or a teammate) | `Branch Guard`, `local-checks` |

Both branches: no force pushes, no deletion, **no bypass actors** (not even admins; an admin who can bypass will, and
the gate stops meaning anything).

- `Branch Guard` is the single CI job (`.github/workflows/branch-guard.yml`). It runs no checks, only the source-branch
  rule below. Its name is stable on purpose: it is what the rule names, and must match exactly. It has no checkout or
  install, so it runs on every PR, drafts and bots included, and always reports.
- `local-checks` is a commit status posted by `scripts/local-pr.sh` after every local step passed and the branch was
  pushed. It is on a **SHA**, not on the PR.

## Applying it

The rules are rulesets stored in git, in `.github/rulesets/`, so they are reviewed like code and can be re-applied.

```sh
bash scripts/apply-rulesets.sh             # creates or updates each ruleset by name
bash scripts/apply-rulesets.sh --export    # writes what is live on the repo back to .github/rulesets/
```

Needs `gh` logged in with admin rights on the repo. Prefer rulesets to classic branch protection: they are exportable
JSON, can layer, and have an explicit bypass list (left empty here).

**Private repositories need a paid GitHub plan (Pro, Team or Enterprise) for rulesets and branch protection.** On the
free plan the API refuses the call; the local gate and the CI still work, they just cannot be enforced.

The branch names in the JSON (`refs/heads/dev`, `refs/heads/main`) must match `DEV_BRANCH` / `MAIN_BRANCH` in
`scripts/pr-gate.config.sh` and the `branches:` lists in `.github/workflows/`.

## Things that surprise people

**Any new commit needs the gate again.** The status belongs to a SHA. Pushing a commit, rebasing, amending, or using
GitHub's **Update branch** button creates a new SHA with no `local-checks`, and the PR is blocked until `/create-pr`
or `/release-main` runs the checks on it. That is the point: what was tested is what is merged. Do not use Update branch;
merge or rebase locally, then run the command again. (The ruleset leaves "require branches to be up to date" off for this reason: it would
force exactly that button.)

**`local-checks` may have to be typed in by hand the first time.** GitHub's required-check picker only lists checks
that reported recently. Before the first gate run, `local-checks` is not offered; type the name in. Applying the
rulesets from JSON avoids the picker entirely.

**`main` accepts PRs from `dev` only.** A ruleset cannot restrict the source branch, so `Branch Guard` has a step
that fails when `github.base_ref` is `main` and `github.head_ref` is not `dev`. Because `Branch Guard` is required, a PR
from any other branch cannot merge.

**Releases are merge commits, and `main` is never merged back into `dev`.** The `protect-main` ruleset allows only the
merge-commit method. Such a merge adds nothing but itself: its tree is `dev`'s at the time. So the gate accepts a
`main` that is ahead of `dev` only by release merges (each a merge commit whose tree equals its `dev` parent, with that
parent in the branch), and a back-merge, which `dev`'s own pull-request rule would block anyway, is never needed. A
squash or rebase release, or a commit made on `main` directly, breaks that: `/release-main` then stops with "origin/main has
commits this branch lacks", and the fix is a PR from a branch off `dev` that merges `main` in.

**Bots.** Dependabot and Renovate PRs are opened by a bot, so nobody runs the gate for them.
`.github/workflows/pr-guard.yml` posts `local-checks` as success for PRs whose author is a bot; `Branch Guard` still runs on
them. It uses `pull_request_target` because a Dependabot-triggered run gets a read-only token. That is safe only while
the job never checks out PR code; do not add a checkout to it. For private packages also add `GH_PACKAGES_TOKEN` under
Settings -> Secrets and variables -> **Dependabot**, or `npm ci` fails on those PRs.

**The status is honor-system.** Anyone with write access can post `local-checks` with `gh api` without running anything.
It exists to stop you forgetting to run the gate, not to stop you faking it. CI runs no checks, so nothing independent
verifies it: the gate is trust-based, an accepted trade-off for a small team. Treat a faked status as a process failure,
not something to engineer around.

**A failed gate leaves no status.** The script posts it only on full success, so a red local run can never satisfy the
rule.
