#!/bin/bash
# Nightly database backup, run on the server by cron. For every database it writes a dump, then proves the dump by
# restoring it into a scratch database and checking that no table or data is missing. Then it copies the dumps off the server
# and reports that it worked.
#
# Once per server, not per project (deploy/droplet-hardening.md, step 13):
#   sudo install -m 750 server-backup.sh /usr/local/sbin/server-backup
#   sudo install -m 600 server-backup.env.example /etc/server-backup.env      # then edit it
#   echo '15 3 * * * root /usr/local/sbin/server-backup >> /var/log/server-backup.log 2>&1' | sudo tee /etc/cron.d/server-backup
#
# Restoring for real, as an admin on the server (a dump holds one database; roles.sql holds the roles):
#   pm2 stop <app>                                                             # as deploy
#   sudo -u postgres createdb --owner=<dbuser> <dbname>_restored
#   sudo cat /var/backups/databases/<date>/<dbname>.dump | sudo -u postgres pg_restore --exit-on-error -d <dbname>_restored
#   look at it, then swap the names, which keeps the damaged one:
#   sudo -u postgres psql -c 'ALTER DATABASE "<dbname>" RENAME TO "<dbname>_damaged"' -c 'ALTER DATABASE "<dbname>_restored" RENAME TO "<dbname>"'
#   pm2 start <app>
# On a new server, run roles.sql first: sudo cat roles.sql | sudo -u postgres psql
set -uo pipefail
umask 077
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
cd /   # postgres can't read root's home folder

ENV_FILE=/etc/server-backup.env
SCRATCH=server_backup_restore_test   # created and dropped by this script; nothing else may use the name

say() { echo "$(date '+%F %T') $*"; }
FAILED=()
problem() { FAILED+=("$*"); say "FAILED: $*"; }
stop() { say "Error: $*"; exit 1; }

[ "$(id -u)" = 0 ] || stop "run this as root"
SKIP_DATABASES=() FILE_PATHS=()
if [ -f "$ENV_FILE" ]; then
    # Root runs what is in this file, so nobody else may write to it.
    [ "$(stat -c %U "$ENV_FILE")" = root ] && [ -z "$(find "$ENV_FILE" -perm /022)" ] || stop "$ENV_FILE must belong to root and be private: chown root: $ENV_FILE; chmod 600 $ENV_FILE"
    source "$ENV_FILE" || stop "could not read $ENV_FILE"
fi
: "${BACKUP_DIR:=/var/backups/databases}" "${KEEP_DAYS:=14}" "${OFFSITE:=}" "${OFFSITE_KEEP_DAYS:=60}" "${PING_URL:=}"
[[ "$KEEP_DAYS" =~ ^[1-9][0-9]*$ && "$OFFSITE_KEEP_DAYS" =~ ^[1-9][0-9]*$ ]] || stop "KEEP_DAYS and OFFSITE_KEEP_DAYS must be a number of days"

exec 9>/run/server-backup.lock
flock -n 9 || stop "a backup is already running"

as_postgres() { runuser -u postgres -- "$@"; }
sql() { as_postgres psql -XAtq -v ON_ERROR_STOP=1 -d "$1" -c "$2"; }
# Every table in a database, and whether it has any rows.
TABLES="SELECT format('%I.%I', schemaname, tablename), (xpath('/row/f/text()', query_to_xml(format('SELECT EXISTS (SELECT 1 FROM %I.%I) AS f', schemaname, tablename), false, true, '')))[1]
        FROM pg_tables WHERE schemaname NOT IN ('pg_catalog', 'information_schema') ORDER BY 1"

# back_up <database>: dump it, restore the dump, compare. The dump only gets its real name once it has been restored.
back_up() {
    local db="$1" file="$DIR/$1.dump" before after missing result=0
    before=$(sql "$db" "$TABLES") || { problem "$db: could not list its tables"; return; }
    as_postgres pg_dump -Fc -d "$db" > "$file.part" || { problem "$db: the dump failed"; return; }

    sql postgres "DROP DATABASE IF EXISTS $SCRATCH" 2>/dev/null
    sql postgres "CREATE DATABASE $SCRATCH TEMPLATE template0" || { problem "$db: could not create the database for the restore test"; return; }
    as_postgres pg_restore --exit-on-error --no-owner --no-privileges -d "$SCRATCH" < "$file.part" || result=1
    after=$(sql "$SCRATCH" "$TABLES") || result=1
    sql postgres "DROP DATABASE IF EXISTS $SCRATCH" || problem "$db: could not drop $SCRATCH"
    [ "$result" = 0 ] || { problem "$db: the dump could not be restored"; return; }

    # In the live database but not in the restored one: a table, or its data.
    missing=$(comm -23 <(sort <<<"$before") <(sort <<<"$after") | awk -F'|' -v after="$after" '
        BEGIN { n = split(after, lines, "\n"); for (i = 1; i <= n; i++) { split(lines[i], f, "|"); seen[f[1]] = 1 } }
        $1 != "" && ($2 == "true" || !($1 in seen)) { print $1 }')
    [ -z "$missing" ] || { problem "$db: restored without ${missing//$'\n'/, }"; return; }
    mv "$file.part" "$file" || { problem "$db: could not save the dump"; return; }
    say "$db: $(du -h "$file" | cut -f1), restored and checked ($(grep -c . <<<"$after") tables)"
}

main() {
    local db path names
    DIR="$BACKUP_DIR/$(date +%F)"
    mkdir -p "$DIR" || stop "could not create $DIR"
    say "Backing up to $DIR"

    as_postgres pg_dumpall --globals-only > "$DIR/roles.sql" || problem "the roles could not be saved"
    names=$(sql postgres "SELECT datname FROM pg_database WHERE NOT datistemplate AND datname NOT IN ('postgres', '$SCRATCH') ORDER BY 1") || problem "could not list the databases"
    [ -n "$names" ] || problem "there are no databases to back up"
    while IFS= read -r db; do
        [ -n "$db" ] || continue
        [[ " ${SKIP_DATABASES[*]} " != *" $db "* ]] || { say "$db: left out (SKIP_DATABASES)"; continue; }
        back_up "$db" </dev/null
    done <<<"$names"

    if [ -n "$OFFSITE" ]; then
        rclone copy "$DIR" "$OFFSITE/databases/$(date +%F)" --exclude '*.part' && say "copied to $OFFSITE" || problem "the dumps were not copied to $OFFSITE"
        for path in "${FILE_PATHS[@]}"; do
            rclone copy "$path" "$OFFSITE/files$path" && say "copied $path" || problem "$path was not copied to $OFFSITE"
        done
    else
        say "Warning: OFFSITE is not set, so these backups are lost if the server is"
    fi

    # Old ones go only after a night when everything worked, so a run of failures never eats the last good backup.
    if [ "${#FAILED[@]}" = 0 ]; then
        find "$BACKUP_DIR" -mindepth 1 -maxdepth 1 -type d -name '20[0-9][0-9]-[0-9][0-9]-[0-9][0-9]' -mtime "+$KEEP_DAYS" -exec rm -rf {} +
        [ -z "$OFFSITE" ] || rclone delete "$OFFSITE/databases" --min-age "${OFFSITE_KEEP_DAYS}d" --rmdirs || problem "old copies in $OFFSITE were not removed"
    fi

    if [ "${#FAILED[@]}" = 0 ]; then
        say "Done"
        [ -z "$PING_URL" ] || curl -fsS -m 10 --retry 5 -o /dev/null "$PING_URL" || say "Warning: could not report to PING_URL"
        exit 0
    fi
    say "${#FAILED[@]} problem(s)"
    [ -z "$PING_URL" ] || curl -fsS -m 10 --retry 5 -o /dev/null --data-raw "$(printf '%s\n' "${FAILED[@]}")" "$PING_URL/fail" || say "Warning: could not report to PING_URL"
    exit 1
}
main
