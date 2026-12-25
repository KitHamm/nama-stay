# Deployment

Hosting follows `docs/standards/deployment.md`: a standalone Next build run by PM2 behind nginx on the DigitalOcean droplet,
Postgres on the same box.

- Public hostname: `nama-stay.kitmakesthings.com` (a subdomain app: no `www` block).
- No uploads, so no `UPLOADS_DIR` or nginx `/uploads/` location.
- Expired demo sessions are purged hourly by system `cron` calling `POST /api/maintenance/purge-demos` on localhost with
  a bearer secret (`MAINTENANCE_SECRET`). The nginx vhost refuses that path to anything but localhost. Set-up, the cron
  line and the manual purge: `deploy/demo-maintenance.md`. A second job, `POST /api/maintenance/expire-holds`, runs every
  five minutes the same way and ends lapsed waitlist holds.
- Production values come from the PM2 ecosystem file's `env_production` block (never in the repo): `DATABASE_URL`,
  `AUTH_SECRET`, `AUTH_URL`, `NEXT_PUBLIC_SITE_URL`, `PORT`, `HOSTNAME=127.0.0.1`, `MAINTENANCE_SECRET`.
- `NEXT_PUBLIC_SITE_URL` is baked in at build and is listed in `REQUIRED_BUILD_ENV` in `scripts/.deploy.env`.
- `SOURCE_CODE_URL` (optional, `env_production`) is the public source repository (https). It is read per request, so
  setting it needs no rebuild. Set it once the repository is public; while it is unset, the source links stay hidden.
- Release order with a migration: `npm run db:deploy:server`, then `npm run build:deploy:server`.

## One-time server set-up (done by Kit, not by tooling)

1. `mkdir -p /var/www/nama-stay /var/www/nama-stay-db`, owned by the deploy user.
2. Set up PM2 as the `deploy` user, following step 11 of `deploy/droplet-hardening.md`. The ecosystem file is
   `~/ecosystem.config.js`, copied from `deploy/ecosystem.config.example.js` with a unique `PORT` and `cwd`
   `/var/www/nama-stay/current`. The `KMT_LOG_ENDPOINT`, `KMT_LOG_SOURCE_ID` and `KMT_LOG_API_KEY` values go in
   `env_production`. The first deploy starts the app. `npm run rollback:server` goes back to the previous release.
3. Add the nginx vhost from `deploy/nginx-vhost.conf` for `nama-stay.kitmakesthings.com` and run
   `certbot -d nama-stay.kitmakesthings.com`.
4. Create the Postgres role and database, then fill `scripts/.deploy.env` (`REMOTE`, `KEY`, `PROD_DATABASE_URL`).
5. DNS: an A record for `nama-stay` on `kitmakesthings.com`.
6. Set up the demo maintenance: the secret, the two cron entries (the hourly purge and the five-minute waitlist job) and the nginx localhost-only location (`deploy/demo-maintenance.md`).
7. Restore the visitor IP behind Cloudflare. In the nginx `http` block (or the vhost), add `set_real_ip_from` for each
   of Cloudflare's published ranges (https://www.cloudflare.com/ips/) and `real_ip_header CF-Connecting-IP;`. Without
   it `$remote_addr`, and so `X-Real-IP`, is Cloudflare's edge address, and every per-IP limit is shared by all
   visitors on that edge. Refresh the ranges when Cloudflare changes them.
8. The uptime check: add the DigitalOcean check on `/api/health` (step 14 of `deploy/droplet-hardening.md`).
9. Leave this app's database out of the nightly backup (step 13 of that guide), before the first deploy: add its name
   (the database in `PROD_DATABASE_URL`) to `SKIP_DATABASES` in `/etc/server-backup.env`, keeping any names already
   listed. The reason: the demo notice promises that a demo's data is deleted after 24 hours, and a dump would keep it
   for weeks. The contact form's messages and each demo's IP hash would sit in dumps on the server and in the off-site
   copies. The schema comes back from the migrations, and visitors create their own demos.
