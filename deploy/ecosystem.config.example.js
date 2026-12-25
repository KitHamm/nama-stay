// PM2 ecosystem entry for one Next.js standalone app. REFERENCE ONLY.
//
// The real file lives on the server (~/ecosystem.config.js of the `deploy` user) and holds every app on
// that droplet plus production secrets. NEVER copy this into a project repository, and never commit real values.
// Add one entry per app to the server's file; fill in the placeholders there.
//
// Deploy scripts restart with:  pm2 restart ~/ecosystem.config.js --only <name> --env production --update-env
// IMPORTANT: `env_production` is only applied when PM2 is started with `--env production`. Every pm2 start/restart
// of this file MUST pass `--env production`, or the app runs without its secrets.
// A variable you REMOVE from this file stays set until the app is started afresh:
//   pm2 delete <name> && pm2 start ~/ecosystem.config.js --only <name> --env production && pm2 save
// A new app is started by its first deploy, which also saves PM2's list. Once per server, so the apps come back after a
// reboot:  pm2 startup

module.exports = {
	apps: [
		{
			name: "<pm2-process>", // PM2_PROCESS in scripts/build-standalone-deploy.sh, eg "acme_dashboard"

			// REMOTE_PATH, then `current`: the link each deploy moves to its new release.
			// Standard project: /var/www/<app>/current   Monorepo app: /var/www/<app>/current/apps/<name> (where server.js is)
			cwd: "/var/www/<app>/current",
			script: "server.js", // the standalone server, not `npm start`

			exec_mode: "fork", // one instance: in-memory caches and rate limiters are per-process
			instances: 1,
			autorestart: true,
			max_memory_restart: "512M",
			kill_timeout: 10000, // on a restart, let requests that are under way finish (PM2's own limit is 1.6 seconds)

			// Defaults applied on every start.
			env: {
				NODE_ENV: "production",
				HOSTNAME: "127.0.0.1", // standalone server.js binds to HOSTNAME (not HOST); keeps it behind nginx
				PORT: "3001", // unique per app on the box; must match proxy_pass in the nginx vhost
			},

			// Applied ONLY by `--env production`. Mirror every variable in the project's .env.example. Values are
			// placeholders here; real ones only on the server.
			env_production: {
				DATABASE_URL: "postgresql://<user>:<password>@localhost:5432/<database>",
				AUTH_SECRET: "<openssl rand -base64 32>",
				AUTH_URL: "https://<host>",

				// Sends warnings and errors to Kit's dashboard (docs/standards/deployment.md). One source per app.
				KMT_LOG_ENDPOINT: "<https://dashboard host>",
				KMT_LOG_SOURCE_ID: "<from the dashboard's Log Sources page>",
				KMT_LOG_API_KEY: "<shown once when the source is created>",

				// Only for apps with uploads (see nginx `location /uploads/`)
				UPLOADS_DIR: "/srv/<project>/uploads",
				UPLOADS_BASE_URL: "https://<host>/uploads",

				// Provider / app specific, eg:
				// GOOGLE_CLIENT_ID: "<...>",
				// GOOGLE_CLIENT_SECRET: "<...>",
				// ALLOWED_GOOGLE_EMAIL: "<...>",
			},
		},
	],
};
