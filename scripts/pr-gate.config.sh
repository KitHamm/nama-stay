# Project config for the local PR gate. Sourced by scripts/local-pr.sh and scripts/release-check.sh, so it is plain
# bash. This file belongs to the project: edit it freely (`project-kit update` will not overwrite your changes).
# Docs: docs/project-standards.md, "Pull request flow", and docs/branch-protection.md.

# --- branches -----------------------------------------------------------------------------------------------------
# `local-pr.sh dev` targets DEV_BRANCH, `local-pr.sh main` targets MAIN_BRANCH and runs the longer tier.
# The workflows in .github/workflows name their branches literally; change both together.
DEV_BRANCH="dev"
MAIN_BRANCH="main"

# --- reviewer -----------------------------------------------------------------------------------------------------
# GitHub login requested as reviewer on the PRs the review bot (ghbot) opens for /create-pr and /release-main: your own,
# since your approval is the one that merges. "" uses the login `gh` is signed in as.
PR_REVIEWER="KitHamm"

# --- services -----------------------------------------------------------------------------------------------------
# Started before the steps. "" when nothing is needed. With a database (docker compose from the kit):
#   SERVICES_CMD="docker compose up -d --wait postgres_test"
SERVICES_CMD="docker compose up -d --wait postgres postgres_test"

# --- integration test workers -------------------------------------------------------------------------------------
# Parallel Vitest workers per integration run, each on its own cloned database. Unset, it defaults to 2; the most it
# will use is 8 (project-standards.md §9). Raise it for a large suite. A value set in your shell wins over this one.
export TEST_WORKERS="${TEST_WORKERS:-2}"

# --- steps --------------------------------------------------------------------------------------------------------
# One "label|command" per entry, run in order from the repo root; the first failure stops the run. The dev tier (every
# PR into DEV_BRANCH) runs STEPS_CHECKS plus the plain build. The main tier (the release) runs STEPS_CHECKS again,
# against MAIN_BRANCH, then the release hygiene checks and builds what will be deployed (`--build`:
# RELEASE_DEPLOY_BUILDS below, or RELEASE_BUILD_CMD).
#
# Monorepo / database example:
#   "lint and types|npm run checks"
#   "ui tokens|node scripts/check-ui-tokens.mjs --base ${DEV_BRANCH:-dev}"
#   "unit tests|npm run test:silent -w apps -w packages --if-present"
#   "integration tests|npm run test:integration:silent --if-present"
#   and for the dev build: "build|npm run build -w apps --if-present"
STEPS_CHECKS=(
	"lint and types|npm run checks"
	"ui tokens|node scripts/check-ui-tokens.mjs --base ${DEV_BRANCH:-dev}"
	"unit tests|npm run test:silent"
	"integration tests|npm run test:integration:silent"
        "accessibility|npm run test:a11y"
)
# The feature workflow's gate runs these same STEPS_CHECKS: a feature's checks.json names them by label.

# --- ui tokens ----------------------------------------------------------------------------------------------------
# Extra paths check-ui-tokens.mjs skips, as space-separated globs (OG images, emails and tests are skipped already).
export UI_TOKENS_IGNORE=""
STEPS_DEV=(
	"${STEPS_CHECKS[@]}"
	"build|npm run build"
)
STEPS_MAIN=(
        "${STEPS_CHECKS[@]/--base $DEV_BRANCH/--base $MAIN_BRANCH}"
        "release checks|bash scripts/release-check.sh --build"
)

# --- release-check.sh ---------------------------------------------------------------------------------------------
# Directories scanned for debug leftovers, TODO/FIXME and process.env use (missing ones are ignored).
RELEASE_SRC_DIRS=(apps packages src app lib)
# Files with this name are not reported for debug statements.
RELEASE_DEBUG_ALLOW_FILES=(seed.ts)
# Where documented env vars live. Globs are expanded.
RELEASE_ENV_EXAMPLES=(.env.example "apps/*/.env.example" "packages/*/.env.example")
# Variables the code may read without an .env.example entry (set by the platform, or dev/CI only).
RELEASE_ENV_IGNORE='^(CI|NODE_ENV)$'
# Pathspecs left out of the secret scan. Test fixtures and docs are skipped by default: remove them to scan those too.
RELEASE_SECRET_EXCLUDES=(':!*.md' ':!package-lock.json' ':!*__tests__*')
# npm audit: the lowest severity that fails the check (low|moderate|high|critical), or "none" to skip the audit.
# A known advisory you cannot fix yet: accept it for the release by name (see release-check.sh) rather than raising this.
RELEASE_AUDIT_LEVEL="high"
# Prisma migrations folder ("" if none), and what to tell people to run before the app build.
RELEASE_MIGRATIONS_DIR="prisma/migrations"
RELEASE_MIGRATE_HINT="npm run db:deploy:server"
# npm scripts run by `release-check.sh --build`, eg (dashboard public) runs build:deploy:dashboard and build:deploy:public.
RELEASE_DEPLOY_BUILDS=()
RELEASE_DEPLOY_BUILD_PREFIX="build:deploy:"
# What `release-check.sh --build` runs when RELEASE_DEPLOY_BUILDS is empty, so a release is always built.
RELEASE_BUILD_CMD="npm run build"
