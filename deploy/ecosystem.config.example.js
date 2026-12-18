// PM2 ecosystem entry for one Next.js standalone app. REFERENCE ONLY.
//
// The real file lives on the server (the deploy script uses /root/ecosystem.config.js) and holds every app on
// that droplet plus production secrets. NEVER copy this into a project repository, and never commit real values.
// Add one entry per app to the server's file; fill in the placeholders there.
//
// Deploy scripts restart with:  pm2 restart /root/ecosystem.config.js --only <name> --env production --update-env
// IMPORTANT: `env_production` is only applied when PM2 is started with `--env production`. Every pm2 start/restart
// of this file MUST pass `--env production`, or the app runs without its secrets.
// First start of a new app (once, then `pm2 save`):
//   pm2 start /root/ecosystem.config.js --only <name> --env production
//   pm2 startup   # once per server, so processes come back after a reboot

module.exports = {
	apps: [
		{
			name: "<pm2-process>", // PM2_PROCESS in scripts/build-standalone-deploy.sh, eg "shirleys_dashboard"

			// Where the deploy script rsyncs the standalone build (REMOTE_PATH).
			// Standard project: /var/www/<app>   Monorepo app: /var/www/<app>/apps/<name> (where server.js ends up)
			cwd: "/var/www/<app>",
			script: "server.js", // the standalone server, not `npm start`

			exec_mode: "fork", // one instance: in-memory caches and rate limiters are per-process
			instances: 1,
			autorestart: true,
			max_memory_restart: "512M",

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
