# Demo maintenance (server set-up)

`POST /api/maintenance/purge-demos` deletes up to 50 demo sessions expired over an hour ago, oldest first, with everything
they own, and answers `200 {"deleted": N, "remaining": true|false}`. A bad or missing secret gets 401; a database failure
gets 500 and the next run tries again. Correctness never depends on cron firing: a missed run only leaves dead rows for
longer.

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

or the loop form:

```bash
until sudo -u deploy curl -fsS -X POST -H @/etc/nama-stay/maintenance.header \
	http://127.0.0.1:<port>/api/maintenance/purge-demos | grep -q '"remaining":false'; do sleep 2; done
```

Running it while the cron run is going is harmless: a demo already deleted is skipped and not counted.
