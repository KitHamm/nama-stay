#!/bin/bash
set -eo pipefail

# Builds the standalone app, uploads it to a folder of its own on the server, switches to it and checks that it
# answers. If it doesn't, the release before it is put back.
#
#   bash scripts/build-standalone-deploy.sh                       build, upload, switch, check
#   bash scripts/build-standalone-deploy.sh --rollback            go back to the release before the live one
#   bash scripts/build-standalone-deploy.sh --rollback=<release>  go to a release by name
#   bash scripts/build-standalone-deploy.sh --releases            list the releases on the server
#   ... --dev                                                     any of these, on the dev/staging copy (see below)
#
# Requires an OpenSSH-format private key at $KEY (set in scripts/.deploy.env).
# Convert a .ppk in PuTTYgen: Conversions -> Export OpenSSH key, then chmod 600.
#
# This script never touches the database. If a release needs migrations, run the db scripts'
# migrate-deploy.sh (npm run db:deploy:server) FIRST, then this. A rollback changes the code only: the database stays
# migrated, so the older release has to work with it.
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
#   "rollback:server": "bash scripts/build-standalone-deploy.sh --rollback",
#   "build:deploy:dev:server": "NEXT_PUBLIC_SITE_URL=https://dev.<domain> bash scripts/build-standalone-deploy.sh --dev",
#
# One-time server setup:
#   sudo mkdir -p /var/www/<app>
#   sudo chown <user>:<user> /var/www/<app>
#   add the app to the PM2 ecosystem config, with its cwd going through /var/www/<app>/current. The first deploy starts it.
#   Dev copy (public app only, and only if you use --dev): /var/www/<app>-dev, a <process>-dev PM2 entry, and an nginx vhost
#   for dev.<domain>.
#   Copy scripts/.deploy.env.example to scripts/.deploy.env (gitignored) and fill it in. The scripts
#   themselves are never edited.

SELF="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/$(basename "${BASH_SOURCE[0]}")"
cd "$(dirname "$SELF")/.."
# --help needs no config, so it is answered before the env file is loaded.
for arg in "$@"; do
    case "$arg" in -h|--help) sed -n '3,20p' "$SELF"; exit 0 ;; esac
done

source scripts/_build-standalone.sh

# Config comes from scripts/.deploy.env (required: APP_NAME, PM2_PROCESS, REMOTE, KEY; see the example).
# Defaults for the optional ones:
: "${REMOTE_PATH:=/var/www/$APP_NAME/}"            # app folder on the server
# PM2 runs as the SSH user (`deploy`, which has no sudo). true is only for an old server where PM2 runs as root.
: "${PM2_USE_SUDO:=false}"
# The ecosystem file, in the home folder of the user PM2 runs as (~ is expanded on the server). Set it to "" in
# .deploy.env for a plain `pm2 restart <PM2_PROCESS>`.
if [ "$PM2_USE_SUDO" = true ]; then : "${PM2_ECOSYSTEM=/root/ecosystem.config.js}"; else : "${PM2_ECOSYSTEM=~/ecosystem.config.js}"; fi
: "${PM2_ENVIRONMENT=production}"                    # the ecosystem env block to use (--env); "" leaves --env out
# RSYNC_EXCLUDES=("data/") in .deploy.env keeps server-only paths in the app folder across deploys.
# Don't put uploads there; keep UPLOADS_DIR outside the app folder (docs/standards/uploads.md).
: "${HEALTH_PATH:=/}"                                # the page that must answer after the switch
: "${HEALTH_TIMEOUT:=60}"                            # seconds it gets to start answering
: "${KEEP_RELEASES:=3}"                              # how many releases stay on the server
[ ! -f scripts/.deploy-secrets ] || fail "scripts/.deploy-secrets is no longer read. Move KEY and PROD_DATABASE_URL into $ENV_FILE and delete it."

# ----------------------------------------------------------------------------------------------

RUN_DEV=false
COMMAND=deploy
ROLLBACK_TO=""
for arg in "$@"; do
    case "$arg" in
        --dev) RUN_DEV=true ;;
        --rollback) COMMAND=rollback ;;
        --rollback=*) COMMAND=rollback; ROLLBACK_TO="${arg#--rollback=}" ;;
        --releases) COMMAND=list ;;
        --migrate) fail "--migrate was removed from this script. Run migrate-deploy.sh (npm run db:deploy:server) first, then this." ;;
        *) fail "Unknown option: $arg (see --help)" ;;
    esac
done

# Adds "-dev" to a path (before any trailing slash) or a plain name.
dev_suffix() { local v="$1"; case "$v" in */) echo "${v%/}-dev/" ;; *) echo "$v-dev" ;; esac; }

if $RUN_DEV; then
    REMOTE_PATH="$(dev_suffix "$REMOTE_PATH")"
    PM2_PROCESS="$(dev_suffix "$PM2_PROCESS")"
    echo "Dev copy: $REMOTE_PATH, PM2 process $PM2_PROCESS"
fi

validate_config
[ "$COMMAND" != deploy ] || check_required_build_env
[ -n "$PM2_PROCESS" ] || fail "PM2_PROCESS is not set in $ENV_FILE (see $ENV_FILE.example)"
REMOTE_PATH="${REMOTE_PATH%/}"
[[ "$REMOTE_PATH" == /?* ]] || fail "REMOTE_PATH must be a full path on the server: $REMOTE_PATH"
[[ "$KEEP_RELEASES" =~ ^[0-9]+$ ]] && [ "$KEEP_RELEASES" -ge 2 ] || fail "KEEP_RELEASES must be 2 or more, or there is nothing to go back to"
SHARED=""
for path in "${RSYNC_EXCLUDES[@]}"; do
    path="${path#/}"; path="${path%/}"
    case "/$path/" in *[*?[]*|*/../*|*/./*|//) fail "RSYNC_EXCLUDES takes plain paths inside the app folder, not patterns: $path" ;; esac
    SHARED+="$path"$'\n'
done

# on_server <command> [argument]: run _server-release.sh there. Every value is quoted for the server's shell.
on_server() {
    local vars tty=()
    vars=$(printf '%s=%q ' ROOT "$REMOTE_PATH" PM2_PROCESS "$PM2_PROCESS" ECOSYSTEM "$PM2_ECOSYSTEM" \
        PM2_ENVIRONMENT "$PM2_ENVIRONMENT" PM2_USE_SUDO "$PM2_USE_SUDO" HEALTH_PATH "$HEALTH_PATH" HEALTH_TIMEOUT "$HEALTH_TIMEOUT" \
        KEEP_RELEASES "$KEEP_RELEASES" SHARED "$SHARED")
    ! $PM2_USE_SUDO || tty=(-t)   # sudo may ask for a password
    $SSH "${tty[@]}" "$REMOTE" "$NVM_INIT $vars bash $(printf '%q ' "$REMOTE_PATH/.release.sh" "$@")"
}

# Connect first: a wrong key or a server that isn't ready shows up before the build, not after it.
echo "Checking $REMOTE:$REMOTE_PATH ..."
open_ssh
rsync -a -e "$SSH" scripts/_server-release.sh "$REMOTE:$REMOTE_PATH/.release.sh" \
    || fail "could not write to $REMOTE_PATH on the server. Once per app: sudo mkdir -p $REMOTE_PATH && sudo chown ${REMOTE%%@*}: $REMOTE_PATH"

case "$COMMAND" in
    list) on_server list; exit ;;
    rollback) on_server rollback ${ROLLBACK_TO:+"$ROLLBACK_TO"}; exit ;;
esac
on_server check

build_standalone

RELEASE="$(date -u +%Y%m%d-%H%M%S)-$(git rev-parse --short HEAD 2>/dev/null || echo manual)"
EXCLUDES=()
while IFS= read -r path; do [ -z "$path" ] || EXCLUDES+=(--exclude "/$path"); done <<<"$SHARED"

echo "Uploading $RELEASE ..."
# --copy-dest: files that are the same as in the live release are copied on the server instead of sent. Copied, not
# linked: Next writes to its own files when it refreshes a page, and that must not reach another release.
# --checksum: compare what is in them. By size and time alone, a changed file could be taken for the old one.
rsync -az --checksum "${EXCLUDES[@]}" --copy-dest=../../current --copy-dest=../.. -e "$SSH" "$STANDALONE/" "$REMOTE:$REMOTE_PATH/releases/$RELEASE.partial/" 2> >(grep -v -- '--copy-dest arg does not exist' >&2)

on_server activate "$RELEASE"
echo "Done. To go back: bash scripts/build-standalone-deploy.sh --rollback$($RUN_DEV && echo ' --dev')"
