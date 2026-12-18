#!/bin/bash
set -euo pipefail

# Local pre-PR gate. Runs the slow checks (integration tests, builds) on this machine instead of in CI, stops at the
# first failure, pushes the branch, then records a `local-checks` commit status on the pushed SHA so the PR can require it.
#
#   bash scripts/local-pr.sh dev      the dev tier  (STEPS_DEV in scripts/pr-gate.config.sh)
#   bash scripts/local-pr.sh main     the main tier (STEPS_MAIN), for a release by hand; /release-main runs STEPS_MAIN itself
#   bash scripts/local-pr.sh dev --skip-checks
#                                     skip the steps (for a change that cannot affect the build or tests: docs, CI
#                                     config, repo housekeeping). Still requires a clean tree and an up-to-date branch,
#                                     still pushes and posts the status, and says in the PR body that the steps were
#                                     skipped. Your call, not verified. Not available for main.
#   bash scripts/local-pr.sh dev --full
#                                     run every step, even those the workflow gate already passed (below)
#
# On a feature/, fix/ or chore/ branch, the dev tier skips a step the workflow gate has already passed on this code:
# its docs/<features|fixes|chores>/<name>/checks.json has the step's label with currentlyPassed and a
# lastCheckedCommit, and nothing outside docs/ has changed since that commit. The summary says which steps came from
# the gate and at which commit. Steps the gate doesn't run (the build) always run here.
#
# The status is posted only when every step passed and nothing changed, so a failed run leaves no status and the PR
# cannot satisfy a required `local-checks` check. A summary of what passed goes to <git-dir>/local-pr-summary.md for
# /create-pr to put in the PR body.
#
# Run by the workflow: /create-pr (dev tier), and /release-main (dev tier with --skip-checks, for its two own PRs).
# See docs/project-standards.md, "Pull request flow".
#
# Honor system by design: the status stops you forgetting to run the gate, it does not stop you faking it.

tier="${1:-}"
skip=0
full=0
usage="usage: local-pr.sh <dev|main> [--skip-checks | --full]"
case "$tier" in dev | main) ;; *) echo "$usage" >&2; exit 2 ;; esac
case "${2:-}" in "") ;; --skip-checks) skip=1 ;; --full) full=1 ;; *) echo "$usage" >&2; exit 2 ;; esac

cd "$(dirname "${BASH_SOURCE[0]}")/.."

# Defaults, overridden by the project's config.
DEV_BRANCH="dev"
MAIN_BRANCH="main"
SERVICES_CMD=""
STEPS_DEV=()
STEPS_MAIN=()
config="scripts/pr-gate.config.sh"
[ -f "$config" ] || { echo "✘ $config is missing (run: npx @kithamm/project-kit add pr-gate)" >&2; exit 1; }
# shellcheck source=/dev/null
source "$config"

if [ "$tier" = "main" ]; then target="$MAIN_BRANCH"; steps=("${STEPS_MAIN[@]}"); else target="$DEV_BRANCH"; steps=("${STEPS_DEV[@]}"); fi

branch=$(git rev-parse --abbrev-ref HEAD)
gitdir=$(git rev-parse --git-dir)
summary="$gitdir/local-pr-summary.md"

die() { echo "✘ $1" >&2; exit 1; }

# The workflow gate's results for this branch's item, if it has any (see the top of this file).
gate_file=""
case "$branch" in
feature/*) gate_file="docs/features/${branch#feature/}/checks.json" ;;
fix/*) gate_file="docs/fixes/${branch#fix/}/checks.json" ;;
chore/*) gate_file="docs/chores/${branch#chore/}/checks.json" ;;
esac

# Prints the commit at which the workflow gate passed this step, if no code has changed since; fails otherwise.
gate_passed_at() {
	local c
	[ "$tier" = "dev" ] && [ "$full" = "0" ] && [ -n "$gate_file" ] && [ -f "$gate_file" ] || return 1
	c=$(LABEL="$1" node -e '
		const e = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"))[process.env.LABEL];
		if (e && e.currentlyPassed === true && e.lastCheckedCommit) console.log(e.lastCheckedCommit);
	' "$gate_file" 2>/dev/null) || return 1
	[ -n "$c" ] && git cat-file -e "$c^{commit}" 2>/dev/null && git diff --quiet "$c" HEAD -- . ':(exclude)docs/' ':(exclude)README.md' || return 1
	echo "$c"
}

# True when every commit origin/<branch> has and HEAD lacks is a release merge: a merge commit whose tree is exactly its
# second parent's, with that parent in HEAD. That is all main gains from a merge-commit release of dev, so dev never
# needs main merged back into it.
only_release_merges_ahead() {
	local c
	for c in $(git rev-list "HEAD..origin/$1"); do
		git rev-parse -q --verify "$c^2" >/dev/null && git diff --quiet "$c^2" "$c" &&
			git merge-base --is-ancestor "$c^2" HEAD || return 1
	done
}

[ "$skip" = "1" ] || [ "${#steps[@]}" -gt 0 ] || die "no steps for the $tier tier in $config"
[ "$branch" != "$target" ] || die "you are on $target; branch off first"
[ -z "$(git status --porcelain)" ] || die "working tree is not clean; commit or stash first, so what is tested is what is pushed"

git fetch -q origin "$target"
git merge-base --is-ancestor "origin/$target" HEAD ||
	{ [ "$tier" = "main" ] && only_release_merges_ahead "$target"; } ||
	die "origin/$target has commits this branch lacks; merge or rebase it first, or the run does not test the merge result"

if [ "$skip" = "1" ]; then
	[ "$tier" = "dev" ] || die "--skip-checks is for the dev tier; a release gets the full checks"
	echo "Skipping the steps (--skip-checks). Changed against origin/$target:"
	git diff --name-only "origin/$target...HEAD" | sed 's/^/    /'
	steps=()
fi

if [ -n "$SERVICES_CMD" ] && [ "$skip" != "1" ]; then
	echo "Starting services"
	bash -c "$SERVICES_CMD" >/dev/null || die "could not start services ($SERVICES_CMD); is Docker running?"
fi

sha=$(git rev-parse HEAD)
# Written to a temp file and only moved into place on success, so a failed run can never leave a summary
# that /create-pr would accept.
rm -f "$summary"
pending="$summary.tmp"
{
	if [ "$skip" = "1" ]; then verb="Local checks SKIPPED"; else verb="Local checks passed"; fi
	echo "$verb on \`${sha:0:7}\` ($(date '+%Y-%m-%d %H:%M')), before opening this PR into \`$target\`:"
	echo
} >"$pending"

[ "$skip" = "1" ] && echo "- ⚠ checks skipped with --skip-checks: no lint, tests or build were run locally" >>"$pending"

# Each step's output is also kept in a log, so a failed step can list what failed at the end instead of leaving it
# hundreds of lines up. Matches the failure lines of vitest, jest, node:test, pytest and go test; ANSI colours are
# stripped first (FORCE_COLOR keeps them on the terminal even though output now goes through tee).
log="$gitdir/local-pr-step.log"
failed_tests() {
	sed 's/\x1b\[[0-9;]*[A-Za-z]//g' "$log" |
		grep -E '^[[:space:]]*(FAIL[[:space:]]|FAILED[[:space:]]|×|✕|✖|●|--- FAIL:)' |
		grep -v '● Console' | sed 's/^[[:space:]]*//' | awk '!seen[$0]++' || true
}
step_failed() {
	local list
	rm -f "$pending"
	list=$(failed_tests)
	if [ -n "$list" ]; then
		echo
		echo "Failed in $1 ($(printf '%s\n' "$list" | wc -l | tr -d ' ') lines, full output in $log):"
		printf '%s\n' "$list" | sed 's/^/    /'
	else
		echo
		echo "Full output of $1 in $log"
	fi
	die "$1 failed; not pushing, no status posted"
}

total_start=$SECONDS
for step in ${steps[@]+"${steps[@]}"}; do
	label="${step%%|*}"
	cmd="${step#*|}"
	echo
	if at=$(gate_passed_at "$label"); then
		echo "✔ $label (passed in the workflow gate at ${at:0:7}; no code changed since)"
		echo "- ✔ $label (passed in the workflow gate at \`${at:0:7}\`, no code changed since)" >>"$pending"
		continue
	fi
	echo "▶ $label"
	start=$SECONDS
	FORCE_COLOR="${FORCE_COLOR:-1}" bash -c "$cmd" 2>&1 | tee "$log" || step_failed "$label"
	took=$((SECONDS - start))
	echo "✔ $label (${took}s)"
	echo "- ✔ $label (${took}s)" >>"$pending"
done
echo "Total: $((SECONDS - total_start))s"

# The commit may have been rewritten by a hook; certify what is actually at HEAD.
[ "$(git rev-parse HEAD)" = "$sha" ] || { rm -f "$pending"; die "HEAD moved during the checks"; }
[ -z "$(git status --porcelain)" ] || { rm -f "$pending"; die "the checks modified tracked files (format or generated output?); review and commit them"; }
mv "$pending" "$summary"

echo
echo "Pushing $branch"
git push -u origin HEAD

repo=$(gh repo view --json nameWithOwner -q .nameWithOwner)
gh api "repos/$repo/statuses/$sha" \
	-f state=success -f context=local-checks \
	-f description="$([ "$skip" = "1" ] && echo "checks skipped (--skip-checks) for $target" || echo "$(grep -c '^- ✔' "$summary") local steps passed for $target")" >/dev/null
echo "Recorded local-checks status on ${sha:0:7}"
