#!/bin/bash
# Helpers shared by every script in this folder. Sourced from the project root (the folder that
# contains scripts/); not run directly.
#
# Nothing in scripts/*.sh is meant to be edited. Every project-specific value, secret or not, lives in
# the gitignored scripts/.deploy.env (copy .deploy.env.example), so `project-kit update` can always
# replace the scripts and the example with new versions.

# The gitignored file holding this project's config (see .deploy.env.example).
ENV_FILE="scripts/.deploy.env"

fail() {
    echo "Error: $*" >&2
    exit 1
}

# Sources a gitignored scripts/ file (relative to the app root), refusing if git would track it.
# Usage: load_ignored_file <path> [required]
load_ignored_file() {
    local file="$1" required="${2:-}"
    if [ ! -f "$file" ]; then
        [ -z "$required" ] || fail "$file not found (copy $file.example to $file and fill it in)"
        return 0
    fi
    if git check-ignore -q "$file" 2>/dev/null || ! git rev-parse --git-dir >/dev/null 2>&1; then
        source "$file"
    else
        fail "$file is not gitignored. Add '**/$file' to .gitignore first."
    fi
}

# Server scripts: check REMOTE/KEY, load the key into ssh-agent and open one SSH connection that every
# rsync/ssh afterwards reuses, so the server sees a single login instead of several in quick
# succession (which sshd MaxStartups/fail2ban can drop). Sets $SSH and $NVM_INIT.
open_ssh() {
    [ -n "$KEY" ] || fail "KEY is not set in $ENV_FILE (see $ENV_FILE.example)"
    [ -f "$KEY" ] || fail "SSH key not found at $KEY"
    [ -n "$REMOTE" ] || fail "REMOTE is not set in $ENV_FILE (see $ENV_FILE.example)"

    # Start an agent only if there isn't one, and stop it again on exit so deploys don't leave agents behind.
    STARTED_AGENT=false
    if [ -z "$SSH_AUTH_SOCK" ]; then
        eval "$(ssh-agent -s)" >/dev/null
        STARTED_AGENT=true
    fi
    ssh-add "$KEY"

    CONTROL_DIR="$(mktemp -d)"
    SSH="ssh -p $SSH_PORT -o StrictHostKeyChecking=accept-new -o ControlPath=$CONTROL_DIR/ctl"
    trap 'ssh -o ControlPath="$CONTROL_DIR/ctl" -O exit "$REMOTE" 2>/dev/null; rm -rf "$CONTROL_DIR"; $STARTED_AGENT && ssh-agent -k >/dev/null 2>&1' EXIT
    $SSH -o ControlMaster=yes -o ControlPersist=600 -fN "$REMOTE"

    # nvm lives in the login user's home; load it so node/npm/pm2 are on PATH.
    NVM_INIT='export NVM_DIR=$HOME/.nvm; [ -s $NVM_DIR/nvm.sh ] && . $NVM_DIR/nvm.sh;'
}

# copy_clean <source-dir> <dest-dir>: replace dest with the contents of source.
# -L: standalone contains symlinks (.next/node_modules/*, workspace packages) which the Windows
# mount can't store, so copy what they point at.
copy_clean() {
    local src="$1" dest="$2"
    [ -n "$dest" ] && [ "$dest" != "/" ] || fail "refusing to clean empty/root destination"
    rm -rf "$dest"
    mkdir -p "$dest"
    cp -rL "$src/." "$dest"
}

# Load the project's config now, so everything sourced after this can use it.
load_ignored_file "$ENV_FILE" required
: "${SSH_PORT:=22}"
