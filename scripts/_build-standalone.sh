#!/bin/bash
# Build steps for build-standalone.sh and build-standalone-deploy.sh. Not edited: config is in .deploy.env.
# Sourced from the app root (the folder with the Next.js package.json); not run directly.
#
# Produces .next/standalone, the runnable app (node server.js, nested under apps/<name> in a
# monorepo). Database migrations are NOT built here; see migrate-deploy.sh in the db scripts.

source scripts/_common.sh

STANDALONE=".next/standalone"
APP_STANDALONE=""   # set by build_standalone: folder inside $STANDALONE that holds server.js

# Guards every `rm -rf` below against an unconfigured or odd name.
validate_config() {
    [[ "$APP_NAME" =~ ^[A-Za-z0-9._-]+$ ]] || fail "APP_NAME is not set (or has odd characters) in $ENV_FILE (see $ENV_FILE.example)"
}

# Deploy builds only: fail unless every REQUIRED_BUILD_ENV variable is set in the shell.
check_required_build_env() {
    local name
    for name in "${REQUIRED_BUILD_ENV[@]}"; do
        [ -n "${!name}" ] || fail "$name is not set in the shell. A deploy build must set it explicitly (next build would otherwise fall back to .env.local or a default). Eg: $name=... npm run <deploy script>"
    done
}

build_standalone() {
    echo "Clearing cache..."
    rm -rf .next/cache

    echo "Building output..."
    npm run build

    echo "Preparing standalone..."
    # In a monorepo the app is nested (standalone/apps/<name>/server.js), so find it rather than
    # hardcoding the path.
    local server_js
    server_js=$(find "$STANDALONE" -name server.js -not -path "*/node_modules/*" | head -n 1)
    [ -n "$server_js" ] || fail "Could not find server.js in $STANDALONE. Is next.config set to output: 'standalone'?"
    APP_STANDALONE=$(dirname "$server_js")

    # server.js serves these but next build does not copy them into the standalone folder.
    mkdir -p "$APP_STANDALONE/.next"
    rm -rf "$APP_STANDALONE/.next/static"
    cp -r .next/static "$APP_STANDALONE/.next/static"
    if [ -d public ]; then
        rm -rf "$APP_STANDALONE/public"
        cp -r public "$APP_STANDALONE/public"
    fi

    # Next copies .env into the standalone output. It holds local dev values (localhost
    # DATABASE_URL, client secrets, ...). Production config comes from the PM2 ecosystem env, and a
    # stray .env on the server would silently fill in any variable PM2 did not set - never ship it.
    find "$STANDALONE" "$APP_STANDALONE" -maxdepth 1 -name '.env*' -type f -delete
}
