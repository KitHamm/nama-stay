# Demo maintenance (server set-up)

`POST /api/maintenance/purge-demos` deletes up to 50 demo sessions expired over an hour ago, oldest first, with everything
they own, and answers `200 {"deleted": N, "remaining": true|false}`. A bad or missing secret gets 401; a database failure
gets 500 and the next run tries again. Correctness never depends on cron firing: a missed run only leaves dead rows for
longer.

`POST /api/maintenance/expire-holds` is the second route, run every five minutes. It ends the lapsed waitlist holds in live
demos' upcoming sessions and offers each freed spot to the next dog in line (or puts it back on sale), and answers
`200 {"settled": N, "remaining": true|false}`. It takes the same secret, the same localhost rule, and answers the same 401
and 500. A missed run only delays passing spots on, and the next run catches up.

## The secret

Generate it with `openssl rand -base64 32` (at least 32 characters, or the route refuses every call). Put it in the
server's PM2 ecosystem entry under `env_production` as `MAINTENANCE_SECRET`, then restart with the new value:

```bash
pm2 restart /root/ecosystem.config.js --only <pm2-process> --env production --update-env
```

Put the same value in a header file only the cron user can read, so it never appears on a command line (`ps`) or in the
crontab:

```bash
sudo mkdir -p /etc/nama-stay
printf 'Authorization: Bearer %s\n' '<secret>' | sudo tee /etc/nama-stay/maintenance.header > /dev/null
sudo chown deploy:deploy /etc/nama-stay/maintenance.header
sudo chmod 600 /etc/nama-stay/maintenance.header
```

Never commit the value anywhere; `.env.example` holds only a placeholder.

## The cron entry

Create `/etc/cron.d/nama-stay-maintenance` (owned by root, mode 644). It runs hourly and calls the app directly on
localhost (PM2 binds it to 127.0.0.1, so it never leaves the box):

```
# Purge demo sessions expired over an hour ago (docs: deploy/demo-maintenance.md in the repo).
17 * * * * deploy curl -fsS --max-time 120 -X POST -H @/etc/nama-stay/maintenance.header http://127.0.0.1:<port>/api/maintenance/purge-demos > /dev/null 2>&1
# End lapsed waitlist holds and offer each spot to the next dog.
*/5 * * * * deploy curl -fsS --max-time 120 -X POST -H @/etc/nama-stay/maintenance.header http://127.0.0.1:<port>/api/maintenance/expire-holds > /dev/null 2>&1
```

Read the results with `pm2 logs <pm2-process>`: each run logs one `Purged expired demo sessions` line with `deleted`,
`failed` and `remaining`. `curl -H @file` needs curl 7.55 or later (Ubuntu 24.04 has it).

## The nginx block

Add this location to the app's vhost (`/etc/nginx/sites-available/nama-stay`), above `location /`, then run
`sudo nginx -t && sudo systemctl reload nginx`. It refuses the path to anything that isn't the box itself, so the public
hostname (through Cloudflare) always gets 403; the secret is the second layer:

```nginx
# Maintenance routes: localhost only. Cron calls the app port directly; this stops the public hostname reaching them.
location ^~ /api/maintenance/ {
	allow 127.0.0.1;
	allow ::1;
	deny all;
	proxy_pass http://127.0.0.1:<port>;
	proxy_http_version 1.1;
	proxy_set_header Host $host;
	proxy_set_header X-Real-IP $remote_addr;
	proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
	proxy_set_header X-Forwarded-Proto $scheme;
}
```

Check it from outside: `curl -i -X POST https://nama-stay.kitmakesthings.com/api/maintenance/purge-demos` answers 403.

## Purging by hand

For example after downtime. Run it on the droplet, repeating until `remaining` is false:

```bash
sudo -u deploy curl -sS -X POST -H @/etc/nama-stay/maintenance.header http://127.0.0.1:<port>/api/maintenance/purge-demos
```

or the loop form. It stops when `remaining` is false, and also when `deleted` is 0, because `remaining: true` with
`deleted: 0` means a demo keeps failing to delete, not that there is more to do. Looping on it would never end:

```bash
while out=$(sudo -u deploy curl -fsS -X POST -H @/etc/nama-stay/maintenance.header \
	http://127.0.0.1:<port>/api/maintenance/purge-demos); do
	echo "$out"
	echo "$out" | grep -q '"remaining":false' && break
	echo "$out" | grep -q '"deleted":0,' && break
	sleep 2
done
```

If a run ends with `deleted: 0` (or `remaining` stays true after a run that deleted something), check the logs with
`pm2 logs <pm2-process>`: each failed demo has its own `Failed to delete expired demo session` line with its
`demoSessionId`. A failing demo stays in the database until it is fixed. Newer expired demos are still purged around it, within the same run.

Running it while the cron run is going is harmless: a demo already deleted is skipped and not counted.
