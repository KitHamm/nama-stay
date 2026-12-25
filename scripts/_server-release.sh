#!/bin/bash
# The part of a deploy that runs ON THE SERVER: switches the app to a release, checks that it answers, and goes back
# to the release before it if it doesn't. build-standalone-deploy.sh uploads it to <app folder>/.release.sh and runs it
# there. Not edited, and not run by hand: use build-standalone-deploy.sh (--rollback, --releases).
#
#   <app folder>/
#     releases/<date>-<time>-<commit>/   one folder per deploy, the newest few kept
#     current -> releases/...            the one that is live: PM2's `cwd` goes through this link
#     shared/                            RSYNC_EXCLUDES paths, linked into every release
#
# No `set -e`: once the link has moved, a failing command must lead to going back, never to stopping halfway.
set -uo pipefail
trap '' HUP PIPE   # a dropped connection must not stop a switch halfway

ROOT="${ROOT%/}"                       # the app folder
: "${HEALTH_PATH:=/}" "${HEALTH_TIMEOUT:=60}" "${KEEP_RELEASES:=3}" "${PM2_ENVIRONMENT:=}" "${PM2_USE_SUDO:=false}" "${SHARED:=}"
ECOSYSTEM="${ECOSYSTEM:-}"
ECOSYSTEM="${ECOSYSTEM/#\~/$HOME}"
SUDO=()
[ "$PM2_USE_SUDO" != true ] || SUDO=(sudo)

fail() { echo "Error: $*" >&2; exit 1; }
# 9>&-: PM2 may start its background daemon here, which would otherwise hold the lock for ever.
run_pm2() { if [ "$PM2_USE_SUDO" = true ]; then sudo -i pm2 "$@"; else pm2 "$@"; fi 9>&- </dev/null; }

releases() { find "$ROOT/releases" -mindepth 1 -maxdepth 1 -type d ! -name '*.partial' ! -name '*.failed' -printf '%f\n' 2>/dev/null | sort; }
current() { [ ! -L "$ROOT/current" ] || basename "$(readlink "$ROOT/current")"; }
# A rename replaces the link in one step, so there is never a moment without one.
point_to() { ln -sfn "releases/$1" "$ROOT/.current.new" && mv -T "$ROOT/.current.new" "$ROOT/current"; }

# Where server.js is inside a folder: "." or, in a monorepo, "apps/<name>". Nothing if it has none.
app_dir() {
    find "$1/" \( -name node_modules -o -path "$ROOT/releases" -o -path "$ROOT/shared" \) -prune -o -name server.js -printf '%d %P\n' 2>/dev/null \
        | sort -n | sed -n '1{s/^[0-9]* //;s|/\{0,1\}server\.js$||;s/^$/./;p}'
}

app_pid() { local pid; pid=$(run_pm2 pid "$PM2_PROCESS" 2>/dev/null | grep -Eo '^[0-9]+$' | tail -n 1); [ "${pid:-0}" = 0 ] || echo "$pid"; }

# Waits until the app answers. 0: it does. 1: it doesn't. 2: PM2 runs it from some other folder.
wait_healthy() {
    local want deadline pid dir port code page="$HEALTH_PATH" down=0
    want=$(readlink -f "$ROOT/current/$(app_dir "$ROOT/current")")
    deadline=$((SECONDS + HEALTH_TIMEOUT)); code="no answer"
    while [ "$SECONDS" -lt "$deadline" ]; do
        sleep 1
        pid=$(app_pid)
        # PM2 stops trying after a run of crashes, so there is nothing left to wait for.
        if [ -z "$pid" ]; then down=$((down + 1)); [ "$down" -lt 5 ] || { echo "    the app keeps stopping"; return 1; }; continue; fi
        down=0
        dir=$("${SUDO[@]}" readlink "/proc/$pid/cwd" 2>/dev/null) || continue
        [ "$dir" = "$want" ] || return 2
        port=$("${SUDO[@]}" cat "/proc/$pid/environ" 2>/dev/null | tr '\0' '\n' | sed -n 's/^PORT=//p' | tail -n 1)
        code=$(curl -s --noproxy '*' -o /dev/null -m 10 -w '%{http_code}' "http://localhost:${port:-3000}$page")
        # A release from before the app had a health page can still be gone back to.
        if [ "$code" = 404 ] && [ "$page" != / ]; then echo "    this release has no $page, so / is checked instead"; page=/; continue; fi
        case "$code" in
            2??|3??)
                # Still the same process a moment later: it isn't crashing and restarting.
                sleep 2
                if [ "$(app_pid)" = "$pid" ]; then echo "    $page answered $code"; return 0; fi ;;
        esac
    done
    [ "$code" != 000 ] || code="no answer"
    echo "    $page: $code after ${HEALTH_TIMEOUT}s"
    return 1
}

# Runs PM2 quietly, but shows what it said if it refused.
pm2_or_say() { local said; said=$(run_pm2 "$@" 2>&1) || { echo "    pm2 $1 failed:"; tail -n 15 <<<"$said"; return 1; }; }

env_args() { [ -z "$PM2_ENVIRONMENT" ] || printf '%s\n' --env "$PM2_ENVIRONMENT"; }

restart_app() {
    local args=() result
    if [ -z "$ECOSYSTEM" ]; then
        pm2_or_say restart "$PM2_PROCESS" --update-env || return 1
    else
        mapfile -t args < <(env_args)
        pm2_or_say restart "$ECOSYSTEM" --only "$PM2_PROCESS" "${args[@]}" --update-env || return 1
    fi
    wait_healthy; result=$?
    # PM2 keeps the folder a process was first started in, whatever the ecosystem file says now. Starting it afresh, once,
    # moves it to `current`.
    if [ "$result" = 2 ] && [ -n "$ECOSYSTEM" ]; then
        echo "    PM2 still runs the app from its old folder, so it is started afresh"
        run_pm2 delete "$PM2_PROCESS" >/dev/null 2>&1
        pm2_or_say start "$ECOSYSTEM" --only "$PM2_PROCESS" "${args[@]}" || return 1
        wait_healthy; result=$?
    fi
    [ "$result" != 2 ] || echo "    PM2 doesn't run $PM2_PROCESS from $ROOT/current: set its cwd to $ROOT/current$(app_dir "$ROOT/current" | sed 's|^|/|;s|^/\.$||')"
    return "$result"
}

# Before the build: everything that would make the switch fail.
check() {
    command -v curl >/dev/null || fail "curl is not installed on the server"
    [ "$PM2_USE_SUDO" = true ] || command -v pm2 >/dev/null || fail "pm2 was not found for $(whoami) on the server"
    mkdir -p "$ROOT/releases" || fail "$(whoami) can't write to $ROOT"
    [ -n "$ECOSYSTEM" ] || return 0
    local entries
    entries=$("${SUDO[@]}" cat "$ECOSYSTEM" | grep -vE '^[[:space:]]*//') || fail "can't read $ECOSYSTEM on the server"
    if grep -qE "[\"'\`]$ROOT(/[^\"'\`]*)?[\"'\`]" <<<"$entries" && ! grep -qE "[\"'\`]$ROOT/current[/\"'\`]" <<<"$entries"; then
        fail "nothing was changed. Each deploy now gets its own folder, so in $ECOSYSTEM on the server change
       the cwd of $PM2_PROCESS from $ROOT/... to $ROOT/current/... (keep what follows), then deploy again.
       Leave PM2 alone: the deploy moves the running app over."
    fi
}

# An app deployed before releases existed has its files straight in $ROOT. Copy them into a release, so there is
# something to go back to. Not hard links: Next writes to its own files when it refreshes a page.
adopt_old_layout() {
    local name="00000000-000000-before-releases" item
    [ ! -L "$ROOT/current" ] && [ -n "$(app_dir "$ROOT")" ] || return 0
    echo "Keeping the version that is live now as releases/$name"
    rm -rf "$ROOT/releases/$name.partial"; mkdir -p "$ROOT/releases/$name.partial"
    while IFS= read -r -d '' item; do cp -a "$item" "$ROOT/releases/$name.partial/" || fail "could not copy $item; nothing was changed"; done \
        < <(find "$ROOT" -mindepth 1 -maxdepth 1 ! -name releases ! -name shared ! -name current ! -name '.release*' -print0)
    link_shared "$name.partial"
    mv -T "$ROOT/releases/$name.partial" "$ROOT/releases/$name" && point_to "$name" || fail "could not set up $ROOT/current; nothing was changed"
    ADOPTED=true
}

# RSYNC_EXCLUDES paths live in shared/, once, and every release links to them.
link_shared() {
    local release="$ROOT/releases/$1" path
    while IFS= read -r path; do
        [ -n "$path" ] || continue
        # First time: take what the app has now.
        if [ ! -e "$ROOT/shared/$path" ]; then
            mkdir -p "$(dirname "$ROOT/shared/$path")"
            if [ -e "$ROOT/$path" ]; then cp -a "$ROOT/$path" "$ROOT/shared/$path"; else mkdir -p "$ROOT/shared/$path"; fi || fail "could not set up shared/$path; nothing was changed"
        fi
        rm -rf "${release:?}/$path"; mkdir -p "$(dirname "$release/$path")"
        ln -s "$ROOT/shared/$path" "$release/$path" || fail "could not link $path; nothing was changed"
    done <<<"$SHARED"
}

prune() {
    local live name kept=1
    live=$(current)
    while IFS= read -r name; do
        [ "$name" != "$live" ] || continue
        kept=$((kept + 1))
        [ "$kept" -le "$KEEP_RELEASES" ] || rm -rf "${ROOT:?}/releases/$name"
    done < <(releases | sort -r)
    # Uploads that never finished.
    find "$ROOT/releases" -mindepth 1 -maxdepth 1 -name '*.partial' -mmin +1440 -exec rm -rf {} +
}

# switch_to <release> <what to call it>: move to a release, and back again if it doesn't work.
switch_to() {
    local release="$1" before
    before=$(current)
    echo "Switching to $release"
    point_to "$release" || fail "could not move $ROOT/current; nothing was changed"
    if restart_app; then
        # What a reboot starts. The folder in it is `current`, so it stays right.
        run_pm2 save >/dev/null 2>&1 || echo "Warning: pm2 save failed, so a reboot may start an older setup" >&2
        echo "Live: $release"
        return 0
    fi
    echo "--- the last lines of its log"
    run_pm2 logs "$PM2_PROCESS" --lines 25 --nostream 2>&1 | tail -n 50
    echo "---"
    if [ -z "$before" ]; then
        rm -f "$ROOT/current"
        echo "There is no release before it to go back to, so the app is not running." >&2
        return 1
    fi
    echo "Going back to $before"
    point_to "$before"
    if restart_app; then echo "$before is live again" >&2; else echo "Error: $before doesn't answer either. THE APP IS DOWN: look at 'pm2 logs $PM2_PROCESS' on the server." >&2; fi
    return 1
}

activate() {
    local release="$1"
    ADOPTED=false
    [ -d "$ROOT/releases/$release.partial" ] || fail "the upload of $release is missing"
    [ -n "$(app_dir "$ROOT/releases/$release.partial")" ] || fail "$release has no server.js; nothing was changed"
    find "$ROOT/releases" -mindepth 1 -maxdepth 1 -name '*.failed' -exec rm -rf {} +
    adopt_old_layout
    link_shared "$release.partial"
    mv -T "$ROOT/releases/$release.partial" "$ROOT/releases/$release" || fail "could not finish $release; nothing was changed"
    if ! switch_to "$release"; then
        mv -T "$ROOT/releases/$release" "$ROOT/releases/$release.failed"   # kept until the next deploy, to look at
        fail "$release did not start properly, so it is not live. Its files are in $ROOT/releases/$release.failed"
    fi
    prune
    if $ADOPTED; then echo "The old files straight in $ROOT are no longer used. scripts/README.md says how to remove them."; fi
}

rollback() {
    local live release="${1:-}"
    live=$(current)
    [ -n "$live" ] || fail "$ROOT has no releases yet"
    # sort is plain text order, which for these names is the order they were deployed in.
    [ -n "$release" ] || release=$(releases | awk -v live="$live" '$0 < live' | tail -n 1)
    [ -n "$release" ] || fail "there is no release older than $live"
    releases | grep -qxF -- "$release" || fail "there is no release called $release (see --releases)"
    [ "$release" != "$live" ] || fail "$release is already live"
    switch_to "$release" || exit 1
}

list() { local live name; live=$(current); while IFS= read -r name; do if [ "$name" = "$live" ]; then echo "$name  <- live"; else echo "$name"; fi; done < <(releases); }

main() {
    case "$1" in
        check) check ;;
        list) list ;;
        activate|rollback)
            exec 9>"$ROOT/.release.lock"
            flock -n 9 || fail "another deploy to $ROOT is switching over right now"
            "$@" ;;
        *) fail "Unknown command: $1" ;;
    esac
    exit
}
main "$@"
