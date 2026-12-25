# Feature workflow

Features and fixes are built through the feature workflow in the `kit` plugin. The plugin's scripts and their README
define the mechanics; these are the rules a project follows.

- **One item per branch.** `/kit:new-feature` grills Kit one question at a time and writes the agreed
  `docs/features/<name>/description.md`; `/kit:write-spec` writes the plan; nothing is built until Kit types
  `/kit:approve-plan`. `/kit:fix` is the path for small changes (no schema, dependency, route, auth, payment, personal data,
  upload or config changes), and agreeing its `fix.md` is the approval; `/kit:fix #12` (and `/kit:new-feature #12`, `/kit:chore #12`) starts
  from a GitHub issue, and `/kit:sign-off` closes the issue when it merges the work into `dev`. An advisory issue is never
  one piece of work: the command lists its numbered findings and Kit picks which to do (`/kit:fix #12 2 5`) or closes the
  issue to leave the rest; `/kit:sign-off` ticks the findings done and closes the issue when none are left. Work from an
  advisory issue opens no new advisory issue: its own advisories go in its PR description. `/kit:chore` is for dependencies, tooling, config and docs: its exceptions to the gate are agreed up front
  and approved with `/kit:approve-plan`.
- **Work done by hand.** Code Kit writes himself, on any branch or uncommitted on `dev`, comes into the workflow with
  `/kit:pick-up`, which writes the item's documents around it. `built.md` in the item folder says what Kit built and what must
  stay as it is: build on it, never redo it.
- **Separate roles, separate agents.** The spec writer (Opus) plans, the builder (Haiku, Opus when escalated)
  builds, the test writer (Sonnet) writes tests from the description, and the reviewers (code quality, security,
  UX, UI design, SEO) only report. Each may change only its own files; a hook enforces it. Those models are the
  defaults: Kit can change each agent's model and effort for every project in `~/.config/kit/models.json`.
- **Plan problems.** When the builder finds the plan wrong it stops, and the spec writer revises the plan. If the revision
  only changes how the agreed feature is built, the build carries on and the PR lists it. Kit approves it with
  `/kit:approve-plan` if it changes the description, approach, data model, dependencies, routes, security or exceptions, or
  if two revisions have already gone ahead since he last approved.
- **The gate decides. `/kit:gate` runs the feature's checks, which are the labels of `STEPS_CHECKS` in
  `scripts/pr-gate.config.sh`, then the reviewers due. Scripts record the results in `checks.json` and
  `reviewers.json`; nobody edits them. A review fails only on blocking findings, and each must name the standard,
  requirement or concrete failure behind it. Advisories never block. The first time an item passes, the small ones that
  need no decision from Kit go back to the builder for one round, and the gate runs again. One that only asks for something
  to be checked goes to the test writer. What the description and approved plan settle isn't raised again.
- **Fail limits.** Three fails in a row on one check or reviewer hands it to Opus; four stops the workflow until Kit
  looks into it and resets `failStreak` by hand.
- **The gate can't be weakened.** Removing a check or reviewer, changing lint, TypeScript, test or formatter config
  or the check scripts, deleting or skipping tests, or adding `eslint-disable`, `@ts-ignore`, `@ts-expect-error`,
  `@ts-nocheck` or `ui-tokens-allow` stops the gate, unless the approved plan's `allowed-changes` lists the
  exception. Fixes can have no exceptions.
- **Shipping.** `/kit:ship` runs whatever comes next until Kit is needed; `/kit:create-pr` gathers the advisories into one
  `advisory` issue, saves the item's token usage and estimated cost in its `usage.md`, refreshes the README's plan, tracker and
  project-wide usage (`/kit:write-readme`, committed into the same PR), and has the review bot open the PR
  into `dev`.
- **A whole project.** `docs/feature-list.md` holds the features in order, with what each depends on, its size and the decisions
  they share. `/kit:roadmap` breaks a large piece of work into rows there. `/kit:queue` shows what needs Kit, what can run and what
  waits; `/kit:approve-plan` takes several names. `/kit:run` works through everything agreed, one item at a time: when one needs Kit
  it goes on with the next. A feature is planned once what it depends on has merged.
- **Budgets.** An item that has cost more than its budget stops for Kit, who looks at why before raising it with
  `/kit:ship <name> --budget <dollars>`.
- **Testing an item.** `/kit:try <name>` checks an item out for Kit to test, with its own packages, and its own copy of the
  development database if it changes the database and the project has a local one. `/kit:try dev` goes back.
- **Keeping up with `dev`.** The workflow merges `dev` into an item's branch itself, before its tests, checks and pull request. It
  settles a clash itself only where it can prove the result; any other is Kit's.
- **Kit's review.** Kit tests the PR, then runs one of two commands. `/kit:sign-off` approves it as Kit and asks, each
  separately, whether to merge it (merge commit), delete the remote branch and delete the local branch; merging
  closes the item's issue. `/kit:request-changes "<what needs changing>"` records the requests as a round in the item's
  `feedback.md`, posts them as Kit's "request changes" review, and `/kit:ship` builds them on the same branch and PR, with
  tests and the gate run again. A request that changes a feature's plan goes through the spec writer and
  `/kit:approve-plan` first, still on that branch. Changes Kit asks for are never a new `/kit:fix` or `/kit:chore`. `/kit:release-main` releases
  `dev` into `main` and `/kit:sign-off release` merges and tags it (see "Pull request flow" in `pr-flow.md`).
- **Records.** `log.md` holds decisions, deviations and one-line notes on failures and fixes, nothing more. Reviews
  stay in the feature's `reviews/` folder. `docs/project-tracker.md` is generated from every unmerged branch.
