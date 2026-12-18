#!/bin/bash
set -eo pipefail

# Builds the standalone app and deploys it straight to the server via rsync, then restarts PM2.
# Requires an OpenSSH-format private key at $KEY (set in scripts/.deploy.env).
# Convert a .ppk in PuTTYgen: Conversions -> Export OpenSSH key, then chmod 600.
#
#   bash scripts/build-standalone-deploy.sh             build, upload, restart
#   bash scripts/build-standalone-deploy.sh --dev       deploy to the dev/staging copy (see below)
#
# This script never touches the database. If a release needs migrations, run the db scripts'
# migrate-deploy.sh (npm run db:deploy:server) FIRST, then this.
#
# --dev deploys the same build to a staging copy of the site (eg dev.example.com) on the same server.
# PUBLIC APPS ONLY: there is one staging site per project, dev.<publicdomain>. Never dev.dashboard.<publicdomain>
# or dev.<anything>.<publicdomain>, and no --dev script in any other app.
# "-dev" is added to REMOTE_PATH and PM2_PROCESS (eg /var/www/site-dev/, site-dev).
# The site URL is baked in at build, so set it in the package.json script, eg
#   "build:deploy:dev:server": "NEXT_PUBLIC_SITE_URL=https://dev.example.com bash scripts/build-standalone-deploy.sh --dev"
# The dev site shares the production database.
#
# Add to package.json:
#   "build:deploy:server": "bash scripts/build-standalone-deploy.sh",
#   "build:deploy:dev:server": "NEXT_PUBLIC_SITE_URL=https://dev.<domain> bash scripts/build-standalone-deploy.sh --dev",
#
# One-time server setup:
#   sudo mkdir -p /var/www/<app>
#   sudo chown <user>:<user> /var/www/<app>
#   add the app to the PM2 ecosystem config, `pm2 start` it once, `pm2 save`
#   Dev copy (public app only, and only if you use --dev): /var/www/<app>-dev, a <process>-dev PM2 entry, and an nginx vhost
#   for dev.<domain>.
#   Copy scripts/.deploy.env.example to scripts/.deploy.env (gitignored) and fill it in. The scripts
#   themselves are never edited.

SELF="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/$(basename "${BASH_SOURCE[0]}")"
cd "$(dirname "$SELF")/.."
# --help needs no config, so it is answered before the env file is loaded.
for arg in "$@"; do
    case "$arg" in -h|--help) sed -n '3,18p' "$SELF"; exit 0 ;; esac
done

source scripts/_build-standalone.sh

# Config comes from scripts/.deploy.env (required: APP_NAME, PM2_PROCESS, REMOTE, KEY; see the example).
# Defaults for the optional ones:
: "${REMOTE_PATH:=/var/www/$APP_NAME/}"            # app folder on the server
: "${PM2_ECOSYSTEM=/root/ecosystem.config.js}"      # set to "" in .deploy.env for a plain `pm2 restart <PM2_PROCESS>`
: "${PM2_ENVIRONMENT=production}"                    # the ecosystem env block to use (--env); "" leaves --env out
: "${PM2_USE_SUDO:=true}"                           # PM2 runs as root on the server
# RSYNC_EXCLUDES=("data/") in .deploy.env keeps server-only paths inside the app folder across deploys.
# Don't put uploads there; keep UPLOADS_DIR outside the app folder (standards §7).
[ ! -f scripts/.deploy-secrets ] || fail "scripts/.deploy-secrets is no longer read. Move KEY and PROD_DATABASE_URL into $ENV_FILE and delete it."

# ----------------------------------------------------------------------------------------------

RUN_DEV=false
for arg in "$@"; do
    case "$arg" in
        --dev) RUN_DEV=true ;;
        --migrate) fail "--migrate was removed from this script. Run migrate-deploy.sh (npm run db:deploy:server) first, then this." ;;
        *) fail "Unknown option: $arg (see --help)" ;;
    esac
done

# Adds "-dev" to a path (before any trailing slash) or a plain name.
dev_suffix() { local v="$1"; case "$v" in */) echo "${v%/}-dev/" ;; *) echo "$v-dev" ;; esac; }

if $RUN_DEV; then
    REMOTE_PATH="$(dev_suffix "$REMOTE_PATH")"
    PM2_PROCESS="$(dev_suffix "$PM2_PROCESS")"
    echo "Dev deploy: $REMOTE_PATH, PM2 process $PM2_PROCESS"
fi

validate_config
check_required_build_env
[ -n "$PM2_PROCESS" ] || fail "PM2_PROCESS is not set in $ENV_FILE (see $ENV_FILE.example)"

build_standalone

echo "Deploying to $REMOTE:$REMOTE_PATH ..."
open_ssh

EXCLUDES=()
for path in "${RSYNC_EXCLUDES[@]}"; do EXCLUDES+=(--exclude "$path"); done

rsync -az --delete "${EXCLUDES[@]}" -e "$SSH" "$STANDALONE/" "$REMOTE:$REMOTE_PATH"

echo "Restarting PM2 process..."
if [ -n "$PM2_ECOSYSTEM" ]; then
    PM2_CMD="pm2 restart $PM2_ECOSYSTEM --only $PM2_PROCESS${PM2_ENVIRONMENT:+ --env $PM2_ENVIRONMENT} --update-env"
else
    PM2_CMD="pm2 restart $PM2_PROCESS --update-env"
fi
$PM2_USE_SUDO && PM2_CMD="sudo -i $PM2_CMD"
$SSH -t "$REMOTE" "$NVM_INIT $PM2_CMD"

echo "Done. Live at $REMOTE:$REMOTE_PATH"
