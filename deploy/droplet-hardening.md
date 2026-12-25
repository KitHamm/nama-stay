# Droplet hardening checklist

Follow along top to bottom and tick each box as you go. Written for a fresh Ubuntu 24.04 DigitalOcean droplet running
Nginx, PostgreSQL and PM2, with Cloudflare in front. Check anything marked *verify* against the current release.

## Before you start

Pick these first and substitute them everywhere below.

| Placeholder | Meaning | Example |
| --- | --- | --- |
| `<admin>` | Admin user with sudo | `kit` |
| `<ssh-port>` | Unused port, 1024 to 65535 | `2849` |
| `deploy` | App user: key-only SSH, no sudo | `deploy` |
| `<site>` | Nginx site file name | `example` |
| `<domain>` | Public hostname | `example.com` |
| `<dbuser>` / `<dbname>` | Postgres role and database, one pair per site | `example` |

- [ ] Cloudflare record for each domain is proxied (orange) and SSL/TLS mode will be Full (strict).

Ground rules:

- Keep your original session open until each step is proven from a second terminal.
- Read each command's output before moving on.
- The DigitalOcean web Recovery Console is your way back in if SSH breaks.

## 1. Update everything

- [ ] Upgrade, then reboot if a kernel was installed. If a config-file prompt appears, keep the local version.

```bash
apt update && apt full-upgrade -y
reboot
```

## 2. Create the admin user

- [ ] Create the user, add to sudo, copy root's authorised key.

```bash
adduser <admin>
usermod -aG sudo <admin>
rsync --archive --chown=<admin>:<admin> ~/.ssh /home/<admin>
```

- [ ] From a new terminal, log in as `<admin>` and run `sudo whoami`. It must print `root`.

## 3. Lock down SSH

- [ ] Check what is already set. The main file must contain `Include /etc/ssh/sshd_config.d/*.conf`.

```bash
ls -l /etc/ssh/sshd_config.d/
sudo grep -rEi '^\s*(PasswordAuthentication|PermitRootLogin|Include)' /etc/ssh/sshd_config /etc/ssh/sshd_config.d/
```

- [ ] Write a drop-in named `00-` so it wins (sshd keeps the first value it reads). Don't edit `sshd_config` directly.

```bash
sudo tee /etc/ssh/sshd_config.d/00-hardening.conf <<'EOF'
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
PubkeyAuthentication yes
AuthenticationMethods publickey
MaxAuthTries 3
LoginGraceTime 20
X11Forwarding no
AllowUsers <admin>
EOF

sudo sshd -t
sudo systemctl restart ssh
sudo sshd -T | grep -Ei 'permitrootlogin|passwordauthentication|allowusers'
```

- [ ] Output shows `permitrootlogin no`, `passwordauthentication no`, `allowusers <admin>`.
- [ ] With the old session still open, log in as `<admin>` in a new window (works), then try `root` (refused).

## 4. UFW

- [ ] Default deny in, allow out, allow SSH first (port 22 for now; step 7 replaces it), then enable.

```bash
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow OpenSSH
sudo ufw enable
sudo ufw status verbose
```

- [ ] Open a fresh SSH session to confirm logins still work.

## 5. Fail2ban

- [ ] Install and write `jail.local` (add `ignoreip` only if you have a static IP).

```bash
sudo apt install fail2ban -y
sudo tee /etc/fail2ban/jail.local <<'EOF'
[DEFAULT]
bantime  = 1h
findtime = 10m
maxretry = 4
backend  = systemd

[sshd]
enabled = true
EOF
sudo systemctl enable --now fail2ban
sudo systemctl restart fail2ban
sudo fail2ban-client status sshd
```

- [ ] The restart matters: `enable --now` does not reload a service that is already running, so the jail would keep package defaults.
- [ ] The jail shows `Journal matches: _SYSTEMD_UNIT=sshd.service + _COMM=sshd`. That is correct on Ubuntu (`+` means OR).
- [ ] Optional: prove banning works, using a reserved documentation address.

```bash
sudo fail2ban-client set sshd banip 203.0.113.5
sudo nft list table inet f2b-table
sudo fail2ban-client set sshd unbanip 203.0.113.5
```

The `f2b-table` only appears after the first ban, so an empty `nft list tables` before then is normal.

## 6. Automatic security updates

- [ ] Install, enable and verify.

```bash
sudo apt install unattended-upgrades apt-listchanges -y
sudo dpkg-reconfigure -plow unattended-upgrades   # choose Yes
cat /etc/apt/apt.conf.d/20auto-upgrades
sudo unattended-upgrade --dry-run --debug 2>&1 | grep -E "Allowed origins|Checking|Packages that will be upgraded|No packages found"
```

- [ ] `20auto-upgrades` has both lines set to `"1"` and Allowed origins includes `noble-security`.
- [ ] Optional: reboot at a fixed time when an update needs it (server time, UTC on DigitalOcean).

```bash
sudo tee /etc/apt/apt.conf.d/52reboot-settings <<'EOF'
Unattended-Upgrade::Automatic-Reboot "true";
Unattended-Upgrade::Automatic-Reboot-Time "04:00";
EOF
apt-config dump | grep -i Automatic-Reboot
```

## 7. Move SSH off port 22

On Ubuntu 24.04 SSH is socket-activated, so a `Port` line in `sshd_config` is ignored. Change the socket unit instead
and keep port 22 open until the new port is proven.

- [ ] Open the new port in UFW (nothing changes yet).

```bash
sudo ufw allow <ssh-port>/tcp
sudo ufw status
```

- [ ] Listen on both ports first.

```bash
sudo mkdir -p /etc/systemd/system/ssh.socket.d
sudo tee /etc/systemd/system/ssh.socket.d/override.conf <<'EOF'
[Socket]
ListenStream=
ListenStream=0.0.0.0:22
ListenStream=[::]:22
ListenStream=0.0.0.0:<ssh-port>
ListenStream=[::]:<ssh-port>
EOF
sudo systemctl daemon-reload
sudo systemctl restart ssh.socket
sudo ss -tlnp | grep -E ':22|:<ssh-port>'
```

- [ ] **Test:** open a new session on `<ssh-port>`. Don't continue until it logs in.
- [ ] Remove port 22 from SSH.

```bash
sudo tee /etc/systemd/system/ssh.socket.d/override.conf <<'EOF'
[Socket]
ListenStream=
ListenStream=0.0.0.0:<ssh-port>
ListenStream=[::]:<ssh-port>
EOF
sudo systemctl daemon-reload
sudo systemctl restart ssh.socket
sudo ss -tlnp | grep -E ':22|:<ssh-port>'
```

- [ ] Remove port 22 from UFW.

```bash
sudo ufw delete allow OpenSSH
sudo ufw status
```

- [ ] Tell fail2ban the new port: add `port = <ssh-port>` under `[sshd]` in `/etc/fail2ban/jail.local`, then restart.

```bash
sudo systemctl restart fail2ban
sudo fail2ban-client status sshd
```

- [ ] Update your SSH client (`~/.ssh/config`, PuTTY) to the new port.

## 8. DigitalOcean Cloud Firewall

- [ ] Networking, Firewalls, Create Firewall. Delete any pre-filled port 22 rule.
- [ ] Inbound: custom TCP `<ssh-port>`, HTTP `80`, HTTPS `443`, sources All IPv4 and All IPv6.
- [ ] Outbound: leave the defaults (apt, certbot and npm need them).
- [ ] Apply to the droplet, then confirm a fresh SSH login on the new port still works.

Restricting 80/443 to Cloudflare's IP ranges is deliberately skipped: the list changes, a stale entry fails silently,
and the gain is small next to the other layers. Authenticated Origin Pulls is the low-maintenance alternative.

## 9. Nginx

- [ ] Install, open 80 and 443, check it is enabled on boot.

```bash
sudo apt install nginx -y
sudo ufw allow 'Nginx Full'
sudo ufw status
systemctl is-active nginx && systemctl is-enabled nginx
```

- [ ] Hide the version by uncommenting `server_tokens off;` in `/etc/nginx/nginx.conf`.

```bash
sudo sed -i 's/^\s*# server_tokens off;/\tserver_tokens off;/' /etc/nginx/nginx.conf
sudo grep -n server_tokens /etc/nginx/nginx.conf
```

- [ ] Replace the default site with catch-alls, so requests to the bare IP or an unknown hostname get nothing. Port 443 uses `ssl_reject_handshake`, so no certificate is needed.

```bash
sudo tee /etc/nginx/sites-available/00-default-deny <<'EOF'
server {
    listen 80 default_server;
    listen [::]:80 default_server;
    server_name _;
    return 444;
}

server {
    listen 443 ssl default_server;
    listen [::]:443 ssl default_server;
    server_name _;
    ssl_reject_handshake on;
}
EOF

sudo rm /etc/nginx/sites-enabled/default
sudo ln -s /etc/nginx/sites-available/00-default-deny /etc/nginx/sites-enabled/00-default-deny
sudo nginx -t && sudo systemctl reload nginx
```

- [ ] Port 80: `curl -sI http://localhost | head -3` prints nothing.
- [ ] Port 443: `curl -kvI https://localhost 2>&1 | grep -iE "alert|handshake|error|failure"` shows `unrecognized name`.
- [ ] Remember: every real site needs its own `server_name`, or it falls into these blocks. Use `nginx-vhost.conf` for the site file.

## 10. PostgreSQL

- [ ] Install and confirm it listens on localhost only.

```bash
sudo apt install postgresql -y
sudo ss -tlnp | grep 5432
```

- [ ] Output shows `127.0.0.1:5432` and `[::1]:5432` only.
- [ ] Generate a password with `openssl rand -hex 24` (hex avoids characters that need URL-encoding in a connection URL). Type it at the prompt, never into chat or shell history.
- [ ] Per site, create one database and one non-superuser role that owns it. Never put the `postgres` superuser in a `DATABASE_URL`.

```bash
sudo -u postgres createuser --pwprompt <dbuser>
sudo -u postgres createdb --owner=<dbuser> <dbname>
sudo -u postgres psql -c "REVOKE CONNECT ON DATABASE <dbname> FROM PUBLIC;"
psql -h 127.0.0.1 -U <dbuser> -d <dbname> -c "select current_user, current_database();"
```

- [ ] The last command shows your user and database. Prisma `migrate deploy` works without `CREATEDB`, so leave the role as is.

## 11. Deploy user, Node and PM2

The deploy script runs from your own machine over SSH, so `deploy` gets its own key-only login with no sudo. A stolen
deploy key can run the site but cannot touch the system.

- [ ] Create the user and give it the public key your deploy script uses.

```bash
sudo adduser --disabled-password --gecos "" deploy
sudo mkdir -p /home/deploy/.ssh
sudo cp /home/<admin>/.ssh/authorized_keys /home/deploy/.ssh/authorized_keys
sudo chown -R deploy:deploy /home/deploy/.ssh
sudo chmod 700 /home/deploy/.ssh
sudo chmod 600 /home/deploy/.ssh/authorized_keys
```

- [ ] Allow it through SSH, otherwise the key is refused.

```bash
sudo sed -i 's/^AllowUsers <admin>$/AllowUsers <admin> deploy/' /etc/ssh/sshd_config.d/00-hardening.conf
sudo sshd -t
sudo systemctl restart ssh
sudo sshd -T | grep -i allowusers
```

- [ ] Log in as `deploy` on `<ssh-port>`, then run `sudo -n true`. It must say a password is required.
- [ ] As `deploy`, install nvm, Node and PM2. Check the latest nvm tag at github.com/nvm-sh/nvm first and use it for `vX.Y.Z`.

```bash
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/vX.Y.Z/install.sh | bash
export NVM_DIR="$HOME/.nvm"
. "$NVM_DIR/nvm.sh"
nvm install 24        # the Node version in docs/standards/core.md
nvm alias default 24
npm install -g pm2
```

- [ ] Enable PM2 on boot: run `pm2 startup systemd` as `deploy`, then run the `sudo env PATH=...` command it prints from `<admin>`.

```bash
systemctl is-enabled pm2-deploy
```

- [ ] As `deploy`, keep PM2's logs from filling the disk (it starts a new file at 10 MB and every night, and keeps 14).

```bash
pm2 install pm2-logrotate
pm2 set pm2-logrotate:retain 14
```

- [ ] The deploy script runs `pm2 save` after every deploy. If you change PM2's list by hand, run it yourself as `deploy`, or a reboot brings the old list back.
- [ ] Point the deploy script at the `deploy` user and `<ssh-port>` (`ssh -p`, `rsync -e "ssh -p <ssh-port>"`), and load nvm in the remote command, since non-interactive SSH doesn't:

```bash
NVM_INIT='export NVM_DIR=$HOME/.nvm; [ -s $NVM_DIR/nvm.sh ] && . $NVM_DIR/nvm.sh;'
```

- [ ] Put the PM2 ecosystem file (see `ecosystem.config.example.js`) at `/home/deploy/ecosystem.config.js`, readable only by `deploy` (`chmod 600`), never in a repo. The deploy script looks for it there. The boot unit hard-codes the Node path, so after upgrading Node with nvm, re-run `pm2 startup`.

## 12. Certbot

- [ ] Install and confirm the renewal timer.

```bash
sudo apt install certbot python3-certbot-nginx -y
certbot --version
systemctl list-timers | grep certbot
```

- [ ] Before issuing: the Cloudflare record points at the droplet, and the site's Nginx file is in `sites-enabled` with `listen 80;` and the exact `server_name`.
- [ ] Back up the site file, check the config, then issue. The `--nginx` plugin edits the file to add the SSL lines and redirect; use `certonly --nginx` instead to fetch the certificate and leave the file alone.

```bash
sudo cp /etc/nginx/sites-available/<site> /etc/nginx/sites-available/<site>.bak
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d <domain>
```

- [ ] Set Cloudflare SSL/TLS mode to Full (strict).
- [ ] Test renewal: `sudo certbot renew --dry-run` ends with all simulated renewals succeeded.

## 13. Nightly backup

`server-backup.sh` dumps every database, restores each dump into a scratch database to prove it works, and copies them off
the server. It needs free disk space for a second copy of the largest database.

- [ ] Make a private Spaces bucket and an access key limited to it (Read/Write/Delete). As root, run `rclone config` and add it as `spaces` (type `s3`, provider `DigitalOcean`).

```bash
sudo apt install rclone -y
sudo rclone config
sudo rclone lsd spaces:<bucket>      # no error
```

- [ ] Copy `server-backup.sh` and `server-backup.env.example` to the server, install them, and fill in `OFFSITE` and `FILE_PATHS`.

```bash
sudo install -m 750 server-backup.sh /usr/local/sbin/server-backup
sudo install -m 600 server-backup.env.example /etc/server-backup.env
sudo nano /etc/server-backup.env
```

- [ ] Run it once by hand. Every database says `restored and checked`, and the last line is `Done`.

```bash
sudo server-backup
sudo rclone ls spaces:<bucket>
```

- [ ] Schedule it, and check the log the next morning.

```bash
echo '15 3 * * * root /usr/local/sbin/server-backup >> /var/log/server-backup.log 2>&1' | sudo tee /etc/cron.d/server-backup
tail /var/log/server-backup.log
```

- [ ] Make a check on healthchecks.io (or similar) that expects a call once a day, and put its address in `PING_URL`. It emails you when a backup fails, and when none ran.
- [ ] Restore one for real, once, with the steps at the top of the script, so the first time isn't an emergency.
- [ ] Someone who takes over the server can also delete the copies in Spaces. `npm run backup:server` keeps a copy on your own machine: run it now and then.

## 14. Uptime

- [ ] In DigitalOcean, Uptime, add an HTTPS check on `https://<host>/api/health` for each hostname. Any answer outside 200 to 299 counts as down.
- [ ] Give each check two alerts to your email: downtime, and the SSL certificate expiring in 14 days.

## Adding another site later

- [ ] Cloudflare DNS record pointing at the droplet (proxied).
- [ ] Database and role, as in step 10.
- [ ] Nginx site file in `sites-enabled` with its own `server_name`, then `sudo nginx -t && sudo systemctl reload nginx`.
- [ ] `sudo certbot --nginx -d <domain>`.
- [ ] First deploy, which starts the app and saves PM2's list.
- [ ] Uptime check, as in step 14. The nightly backup includes the new database by itself; add an uploads folder to `FILE_PATHS`.

## When something changes, update every place it lives

- **New SSH user:** add to `AllowUsers` in `/etc/ssh/sshd_config.d/00-hardening.conf`, then `sudo sshd -t && sudo systemctl restart ssh`.
- **New SSH port:** the `ssh.socket` override, UFW, the DigitalOcean Cloud Firewall, the fail2ban `port` line, and your saved sessions and deploy script.
- **New Node version under nvm:** re-run `pm2 startup` so the boot unit points at the new path.
- **Certificate or SSL problems:** check Cloudflare is on Full (strict) and the origin certificate is valid.

## Deliberately left out

- Restricting 80/443 to Cloudflare IP ranges (see step 8).
- Lynis audit.
- DigitalOcean's own Droplet backups. They copy the disk while the database is running and can't be tested without starting a new Droplet. They are worth adding for getting a whole server back, not in place of step 13.
