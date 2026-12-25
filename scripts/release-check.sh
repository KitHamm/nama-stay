#!/bin/bash
set -uo pipefail

# Release-readiness checks for a dev -> main merge. Everything here is a check the per-PR CI does NOT do:
# whole-tree hygiene, env-var coverage, dependency audit and the deploy builds. It deliberately does not
# re-run lint, types or tests.
#
#   bash scripts/release-check.sh            fast checks only
#   bash scripts/release-check.sh --build    also run the deploy builds, or RELEASE_BUILD_CMD if none (slow; not in the default main tier)
#
# Project-specific parts (directories, env-var exclusions, migrations path, deploy builds, audit level) are in
# scripts/pr-gate.config.sh. Exits non-zero if any check fails. Warnings never fail the run.
#
# A risk you have accepted for one release goes in docs/releases/v<version>/accepted (/kit:release-main writes it when you
# say so), one per line:
#   advisory GHSA-xxxx-xxxx-xxxx why it is safe to ship with
#   migration 20260101120000_drop_old_column why losing that data is intended

cd "$(dirname "${BASH_SOURCE[0]}")/.."

DEV_BRANCH="dev"
RELEASE_SRC_DIRS=(apps packages src app lib)
RELEASE_DEBUG_ALLOW_FILES=()
RELEASE_ENV_EXAMPLES=(.env.example)
RELEASE_ENV_IGNORE='^(CI|NODE_ENV)$'
RELEASE_SECRET_EXCLUDES=(':!*.md' ':!package-lock.json' ':!*__tests__*')
RELEASE_AUDIT_LEVEL="high"
RELEASE_MIGRATIONS_DIR=""
RELEASE_MIGRATE_HINT=""
RELEASE_DEPLOY_BUILDS=()
RELEASE_DEPLOY_BUILD_PREFIX="build:deploy:"
RELEASE_BUILD_CMD="npm run build"
config="scripts/pr-gate.config.sh"
# shellcheck source=/dev/null
[ -f "$config" ] && source "$config"

version=$(node -p 'require("./package.json").version' 2>/dev/null)
accepted_file="${RELEASE_ACCEPTED:-docs/releases/v$version/accepted}"
accepted() { # accepted <advisory|migration>: the ids accepted for this release
	[ -f "$accepted_file" ] && awk -v kind="$1" '$1 == kind { print $2 }' "$accepted_file"
}

failed=0
pass() { echo "  ✔ $1"; }
warn() { echo "  ! $1"; }
fail() { echo "  ✘ $1"; failed=1; }

src=()
for d in "${RELEASE_SRC_DIRS[@]}"; do [ -d "$d" ] && src+=("$d"); done
excludes=(--exclude-dir=node_modules --exclude-dir=.next --exclude-dir=dist --exclude-dir=__tests__ --include=*.ts --include=*.tsx --include=*.mts --include=*.js --include=*.mjs)
for f in "${RELEASE_DEBUG_ALLOW_FILES[@]}"; do excludes+=("--exclude=$f"); done
scan() { [ "${#src[@]}" -gt 0 ] && grep -r "$@" "${src[@]}" "${excludes[@]}" 2>/dev/null; }

echo "Branch"
branch=$(git rev-parse --abbrev-ref HEAD)
[ "$branch" = "$DEV_BRANCH" ] && pass "on $DEV_BRANCH" || warn "on '$branch', not $DEV_BRANCH"
[ -z "$(git status --porcelain)" ] && pass "working tree clean" || fail "uncommitted changes"
git fetch -q origin 2>/dev/null
if [ "$(git rev-parse HEAD)" = "$(git rev-parse "origin/$DEV_BRANCH" 2>/dev/null)" ]; then pass "in sync with origin/$DEV_BRANCH"; else fail "not in sync with origin/$DEV_BRANCH"; fi

echo "Debug leftovers"
debug=$(scan -En "console\.(log|debug)|debugger|\b(it|describe|test)\.only\(")
[ -z "$debug" ] && pass "none" || { fail "debug statements in source"; echo "$debug" | sed 's/^/      /'; }
todo=$(scan -En "\b(TODO|FIXME|XXX)\b")
[ -z "$todo" ] && pass "no TODO/FIXME" || { warn "TODO/FIXME markers (check each is recorded as deferred)"; echo "$todo" | sed 's/^/      /'; }

echo "Secrets"
secrets=$(git grep -nE "sk_(live|test)_[A-Za-z0-9]{10,}|whsec_[A-Za-z0-9]{10,}|AKIA[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{22,}|-----BEGIN [A-Z ]*PRIVATE KEY-----" -- . "${RELEASE_SECRET_EXCLUDES[@]}" 2>/dev/null)
[ -z "$secrets" ] && pass "no key-shaped strings in tracked files" || { fail "key-shaped strings"; echo "$secrets" | sed 's/^/      /'; }
tracked_env=$(git ls-files | grep -E "(^|/)\.env($|\.local|\.production)")
[ -z "$tracked_env" ] && pass "no tracked .env files" || fail "tracked env files: $tracked_env"

echo "Env vars"
# Every variable read in source must appear in some .env.example, so the PM2 ecosystem file can be filled in from them.
# Whole-line comments are skipped, so a commented-out option does not count as a read.
used=$(scan -hE "process\.env\.[A-Z_0-9]+" | grep -vE '^[[:space:]]*(//|/\*|\*)' |
	grep -oE "process\.env\.[A-Z_0-9]+" | sed 's/process\.env\.//' | sort -u)
shopt -s nullglob
examples=()
for g in "${RELEASE_ENV_EXAMPLES[@]}"; do for f in $g; do [ -f "$f" ] && examples+=("$f"); done; done
shopt -u nullglob
if [ "${#examples[@]}" -eq 0 ]; then
	[ -z "$used" ] && pass "no variables read" || fail "variables are read but no .env.example exists (RELEASE_ENV_EXAMPLES)"
else
	documented=$(cat "${examples[@]}" | grep -oE "^[A-Z_0-9]+" | sort -u)
	missing=$(comm -23 <(echo "$used") <(echo "$documented") | grep -vE "$RELEASE_ENV_IGNORE")
	[ -z "$missing" ] && pass "every variable is in an .env.example" || { fail "missing from .env.example:"; echo "$missing" | sed 's/^/      /'; }
fi

echo "Dependencies"
if [ "$RELEASE_AUDIT_LEVEL" = "none" ]; then
	warn "npm audit skipped (RELEASE_AUDIT_LEVEL=none)"
elif audit=$(npm audit --omit=dev --audit-level="$RELEASE_AUDIT_LEVEL" 2>&1); then
	pass "no $RELEASE_AUDIT_LEVEL or worse advisories in production deps"
else
	# Each advisory at that level has to be accepted by name; anything else, or a report that can't be read, fails.
	open=$({ npm audit --omit=dev --json 2>/dev/null || true; } | LEVEL="$RELEASE_AUDIT_LEVEL" ACCEPTED="$(accepted advisory)" node -e '
		const levels = ["info", "low", "moderate", "high", "critical"];
		const report = JSON.parse(require("fs").readFileSync(0, "utf8"));
		const found = new Map();
		for (const v of Object.values(report.vulnerabilities)) {
			for (const a of v.via) {
				if (typeof a !== "object" || levels.indexOf(a.severity) < levels.indexOf(process.env.LEVEL)) continue;
				const id = /GHSA(-[0-9a-z]{4}){3}/.exec(a.url)?.[0] ?? String(a.source);
				found.set(id, `${id} ${a.severity} ${a.name}: ${a.title}`);
			}
		}
		if (!found.size) process.exit(1);
		const ok = new Set(process.env.ACCEPTED.split("\n"));
		for (const [id, line] of found) if (!ok.has(id)) console.log(line);
	' 2>/dev/null)
	if [ $? -ne 0 ]; then
		fail "npm audit failed"; echo "$audit" | tail -20 | sed 's/^/      /'
	elif [ -n "$open" ]; then
		fail "npm audit found $RELEASE_AUDIT_LEVEL or worse advisories"; echo "$open" | sed 's/^/      /'
	else
		warn "every $RELEASE_AUDIT_LEVEL or worse advisory is accepted for this release ($accepted_file)"
	fi
fi

if [ -n "$RELEASE_MIGRATIONS_DIR" ]; then
	echo "Migrations"
	latest=$(ls "$RELEASE_MIGRATIONS_DIR" 2>/dev/null | grep -E "^[0-9]" | tail -1)
	pass "latest migration: ${latest:-none}${RELEASE_MIGRATE_HINT:+ ($RELEASE_MIGRATE_HINT)}"
	# Statements that lose data or fail on a table with rows, in migrations this release adds or changes.
	destructive='DROP[[:space:]]+(TABLE|COLUMN|SCHEMA|TYPE|DATABASE)|TRUNCATE[[:space:]]|DELETE[[:space:]]+FROM|ALTER[[:space:]]+COLUMN[[:space:]].*[[:space:]]TYPE[[:space:]]|SET[[:space:]]+NOT[[:space:]]+NULL|RENAME[[:space:]]+(TO|COLUMN)'
	if ! changed=$(git diff --name-only --diff-filter=AMR "origin/${MAIN_BRANCH:-main}...HEAD" -- "$RELEASE_MIGRATIONS_DIR" 2>/dev/null); then
		fail "cannot compare migrations with origin/${MAIN_BRANCH:-main}"
		changed=""
	fi
	risky=0
	while IFS= read -r file; do
		[ -f "$file" ] || continue
		hits=$({ grep -vE '^[[:space:]]*(--|//)' "$file" | grep -iE "$destructive"
			grep -iE 'ADD[[:space:]]+COLUMN[[:space:]].*NOT[[:space:]]+NULL' "$file" | grep -ivE 'DEFAULT'; } | sed 's/^[[:space:]]*//')
		[ -n "$hits" ] || continue
		# The migration's name: the folder or file directly inside the migrations directory.
		name=${file#"${RELEASE_MIGRATIONS_DIR%/}/"}
		name=${name%%/*}
		if accepted migration | grep -qxF "$name"; then
			warn "$name is destructive and accepted for this release"
		else
			risky=1
			fail "destructive migration $name"; echo "$hits" | sed 's/^/      /'
		fi
	done <<<"$changed"
	[ "$risky" = "0" ] && pass "no unaccepted destructive statements"
fi

if [ "${1:-}" = "--build" ]; then
	echo "Deploy builds"
	# With no deploy builds configured this runs RELEASE_BUILD_CMD.
	if [ "${#RELEASE_DEPLOY_BUILDS[@]}" -eq 0 ]; then
		warn "no deploy builds configured (RELEASE_DEPLOY_BUILDS); running $RELEASE_BUILD_CMD"
		if bash -c "$RELEASE_BUILD_CMD" >/dev/null 2>&1; then pass "$RELEASE_BUILD_CMD"; else fail "$RELEASE_BUILD_CMD failed (run it directly to see why)"; fi
	fi
	for app in "${RELEASE_DEPLOY_BUILDS[@]}"; do
		script="$RELEASE_DEPLOY_BUILD_PREFIX$app"
		if npm run "$script" >/dev/null 2>&1; then pass "$script"; else fail "$script failed (run it directly to see why)"; fi
	done
fi

echo
if [ "$failed" -eq 0 ]; then echo "Release checks passed."; else echo "Release checks FAILED."; fi
exit "$failed"
