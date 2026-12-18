#!/bin/bash
set -eo pipefail

# Applies Prisma migrations to the production database on the server. It never builds or deploys any
# app. Run it BEFORE build-standalone-deploy.sh whenever a release has new migrations, so the database
# is ready when the new app code starts.
#
#   bash scripts/migrate-deploy.sh             upload the migrations and run them on the server
#   bash scripts/migrate-deploy.sh --package   no server: write the migration folder to $BASE/$DB_NAME
#                                              for a manual upload (see "Manual upload" below)
#
# Packages schema.prisma + migrations/ (see PRISMA_DIR in .deploy.env), rsyncs them to REMOTE_DB_PATH on
# the server, then runs `npm install && npx prisma migrate deploy` there. Needs KEY, REMOTE, SSH_PORT and
# PROD_DATABASE_URL in scripts/.deploy.env. The URL is sent over SSH stdin for the migrate run only, so
# no .env file is needed on the server. Running it again with nothing new to apply is harmless.
#
# Manual upload: upload the $BASE/$DB_NAME folder, then on the server
#   cd <db folder> && npm install && DATABASE_URL=... npx prisma migrate deploy
#
# Add to package.json (a monorepo adds the same script at the root, running it in packages/db):
#   "db:deploy:server": "bash scripts/migrate-deploy.sh",
#
# One-time server setup:
#   sudo mkdir -p /var/www/<db name>
#   sudo chown <user>:<user> /var/www/<db name>

SELF="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/$(basename "${BASH_SOURCE[0]}")"
cd "$(dirname "$SELF")/.."
# --help needs no config, so it is answered before the env file is loaded.
for arg in "$@"; do
    case "$arg" in -h|--help) sed -n '3,15p' "$SELF"; exit 0 ;; esac
done

source scripts/_migrate.sh

# Config comes from scripts/.deploy.env (required: DB_NAME, and for a server run REMOTE, KEY,
# PROD_DATABASE_URL; BASE for --package; see the example). Default for the optional one:
: "${REMOTE_DB_PATH:=/var/www/$DB_NAME/}"           # migration folder on the server

# ----------------------------------------------------------------------------------------------

PACKAGE_ONLY=false
for arg in "$@"; do
    case "$arg" in
        --package) PACKAGE_ONLY=true ;;
        *) fail "Unknown option: $arg (see --help)" ;;
    esac
done

has_prisma
validate_config

if $PACKAGE_ONLY; then
    [ -n "$BASE" ] || fail "BASE is not set in $ENV_FILE (see $ENV_FILE.example)"
    build_migrate_bundle
    copy_clean "$MIGRATE_BUNDLE" "$BASE/$DB_NAME"
    echo "Done. Upload $BASE/$DB_NAME to the server, then run migrate deploy there."
    exit 0
fi

[ -n "$PROD_DATABASE_URL" ] || fail "PROD_DATABASE_URL is not set in $ENV_FILE (see $ENV_FILE.example)"

build_migrate_bundle

echo "Uploading Prisma migrations to $REMOTE:$REMOTE_DB_PATH ..."
open_ssh
# node_modules on the server is created there by npm install, so keep it across runs.
rsync -az --delete --exclude 'node_modules/' -e "$SSH" "$MIGRATE_BUNDLE/" "$REMOTE:$REMOTE_DB_PATH"

# The URL goes over stdin so it never lands on the server's disk or in its process list.
# prisma.config.ts reads DATABASE_URL from the environment (dotenv won't override it).
# No -t: stdin carries the URL, and nothing here needs a terminal.
echo "Running migrations..."
printf '%s\n' "$PROD_DATABASE_URL" | $SSH "$REMOTE" "$NVM_INIT IFS= read -r DATABASE_URL && export DATABASE_URL && cd '$REMOTE_DB_PATH' && npm install --no-audit --no-fund && npx prisma migrate deploy"

echo "Done. Migrations applied via $REMOTE:$REMOTE_DB_PATH"
