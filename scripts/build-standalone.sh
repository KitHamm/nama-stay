#!/bin/bash
set -eo pipefail

# Builds the Next.js standalone app.
#
#   bash scripts/build-standalone.sh               local build    -> $LOCAL_OUTPUT (inside the project)
#   bash scripts/build-standalone.sh --deployable  deploy build   -> $BASE/$APP_NAME
#
# --deployable writes to the Windows file system so the package can be uploaded by hand. It never
# includes database migrations; for a manual migration upload see `migrate-deploy.sh --package`.
#
# Add to package.json:
#   "build:local": "bash scripts/build-standalone.sh",
#   "build:deploy": "bash scripts/build-standalone.sh --deployable",
#
# Server side (--deployable output):
#   $APP_NAME/  runnable app:  node server.js  (env comes from the PM2 ecosystem config)

SELF="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/$(basename "${BASH_SOURCE[0]}")"
cd "$(dirname "$SELF")/.."
# --help needs no config, so it is answered before the env file is loaded.
for arg in "$@"; do
    case "$arg" in -h|--help) sed -n '3,10p' "$SELF"; exit 0 ;; esac
done

source scripts/_build-standalone.sh

# Optional config from scripts/.deploy.env: LOCAL_OUTPUT (default dist/<APP_NAME>), BASE (--deployable).
: "${LOCAL_OUTPUT:=dist/$APP_NAME}"

DEPLOYABLE=false
for arg in "$@"; do
    case "$arg" in
        --deployable) DEPLOYABLE=true ;;
        *) fail "Unknown option: $arg (see --help)" ;;
    esac
done

validate_config
$DEPLOYABLE && check_required_build_env

if $DEPLOYABLE; then
    [ -n "$BASE" ] || fail "BASE is not set in $ENV_FILE (see $ENV_FILE.example)"
    OUTPUT="$BASE/$APP_NAME"
else
    [ -n "$LOCAL_OUTPUT" ] || fail "LOCAL_OUTPUT is not set in $ENV_FILE"
    OUTPUT="$LOCAL_OUTPUT"
fi

build_standalone

# Clean only after a successful build so a failed build doesn't wipe the previous output.
echo "Copying app to $OUTPUT..."
copy_clean "$STANDALONE" "$OUTPUT"

if $DEPLOYABLE; then
    echo "Done. Upload $OUTPUT to the server."
else
    echo "Done. Local build at $OUTPUT"
fi
