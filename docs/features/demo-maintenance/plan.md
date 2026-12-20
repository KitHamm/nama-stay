# Demo maintenance: plan

## Approach
The purge is a machine-to-machine route handler, the case standards §6 allows: `POST /api/maintenance/purge-demos`,
called hourly by system cron on the droplet (standards §10: no in-process timer, no worker). The route does three
things in order: it checks the bearer secret with a pure helper (`lib/maintenance/maintenance-auth.ts`), it calls
`purgeExpiredDemos()` (`lib/demo/purge-expired-demos.ts`, next to `createDemoSession`), and it shapes the response.
The purge picks up to 50 demo sessions whose `expiresAt` is more than an hour in the past, oldest first. It deletes
them one at a time with `deleteMany({ where: { id, expiresAt: { lt: cutoff } } })`. That is one `DELETE` statement,
so each demo is its own short transaction, and the database's `ON DELETE CASCADE` removes everything the demo owns in
that same statement. The `NO ACTION` relations are checked only at the end of the statement, which the existing
`demoSession.delete` calls in the integration tests already rely on. A demo that a concurrent run has already deleted
matches no row (count 0), so it is skipped and not counted, with no error. A failure on one demo is caught, logged with
the demo's id and the run carries on. A failure of the first read (the database is down) propagates, and the route
answers 500. The route is left out of the `proxy.ts` matcher, as standards §6 asks for routes with their own auth.
The server set-up goes in a new project-owned file, `deploy/demo-maintenance.md`: the cron entry, the nginx
localhost-only location and the manual `curl`. The kit-managed `deploy/nginx-vhost.conf` and
`deploy/ecosystem.config.example.js` are left untouched, so `project-kit update` can still replace them.

## Changes at a glance
- Data model: none (`DemoSession.expiresAt` is already indexed; every owned model already cascades from `DemoSession`)
- Dependencies: none (`node:crypto`, `@kithamm/logger` and Prisma are already in use)
- Routes, actions and components:
    - `app/api/maintenance/purge-demos/route.ts` (new): `POST` only
    - `lib/maintenance/maintenance-auth.ts` (new): the bearer secret check
    - `lib/demo/purge-expired-demos.ts` (new): the purge
    - `proxy.ts` (change): leave `api/maintenance` out of the matcher
    - `.env.example` (change): `MAINTENANCE_SECRET` placeholder
    - `deploy/demo-maintenance.md` (new), `docs/deployment.md` and `docs/data-model.md` (change): documentation
- Exceptions to the gate: none

## Build order

### 1. Maintenance secret check
Files: `lib/maintenance/maintenance-auth.ts` (new), `.env.example` (change)

Create `lib/maintenance/maintenance-auth.ts`. It is pure: it takes the header and the secret as arguments, so it can be
tested without env stubs. The route reads the env (standards §8: read at the point of use).

```ts
import { createHash, timingSafeEqual } from "node:crypto";

// Shorter secrets are treated as unset: the route is never open by default or with a guessable secret.
export const MIN_MAINTENANCE_SECRET_LENGTH = 32;
const BEARER_PREFIX = "Bearer ";

export type MaintenanceAuthResult = "ok" | "not-configured" | "denied";

/**
 * Checks an Authorization header against MAINTENANCE_SECRET. "not-configured" when the secret is missing or shorter
 * than MIN_MAINTENANCE_SECRET_LENGTH (every call is refused), "denied" for a missing, malformed or wrong header.
 * Both sides are hashed to SHA-256 first, so timingSafeEqual always compares equal-length buffers and the comparison
 * reveals neither the secret's length nor how much of it matched.
 */
export function checkMaintenanceAuth(authorization: string | null, secret: string | undefined): MaintenanceAuthResult {
	if (!secret || secret.length < MIN_MAINTENANCE_SECRET_LENGTH) return "not-configured";
	if (!authorization || !authorization.startsWith(BEARER_PREFIX)) return "denied";
	const given = createHash("sha256").update(authorization.slice(BEARER_PREFIX.length)).digest();
	const expected = createHash("sha256").update(secret).digest();
	return timingSafeEqual(given, expected) ? "ok" : "denied";
}
```

Do not trim the header or the secret: the token must match exactly.

In `.env.example`, add this block after the `AUTH_URL` lines (before `NEXT_PUBLIC_SITE_URL`):

```
# Bearer secret for the hourly demo purge (POST /api/maintenance/purge-demos, see deploy/demo-maintenance.md). At least
# 32 characters, or the route refuses every call. Generate one with: openssl rand -base64 32
MAINTENANCE_SECRET=change-me
```

The placeholder is deliberately shorter than 32 characters, so a copied `.env.example` leaves the route closed. Do not
edit `.env.local`.

Done when: `npm run checks` passes.

### 2. Purge expired demo sessions
Files: `lib/demo/purge-expired-demos.ts` (new)

```ts
import { createLogger } from "@kithamm/logger";
import { prisma } from "@/lib/prisma";
import { toError } from "@/lib/to-error";

const log = createLogger("demoPurge");

// A demo is purged only once it has been expired this long, so a write that began just before expiry has finished.
export const PURGE_GRACE_MS = 60 * 60 * 1000;
// Demo sessions deleted per run at most. At most 200 demos are live, each for 24 hours, so 50 an hour keeps up; a
// backlog (after downtime) clears over later runs.
export const PURGE_BATCH_SIZE = 50;

export type PurgeResult = { deleted: number; failed: number; remaining: boolean };

/**
 * Deletes up to PURGE_BATCH_SIZE demo sessions whose expiresAt is more than PURGE_GRACE_MS before `now`, oldest
 * expiresAt first. Each delete is one statement (its own transaction), and the database cascades it to everything the
 * demo owns. A demo already deleted by an overlapping run matches nothing and isn't counted. A failed delete is logged
 * with the demo's id and the run carries on. A failed read (the database is unreachable) throws.
 */
export async function purgeExpiredDemos(now: Date = new Date()): Promise<PurgeResult> {
	const cutoff = new Date(now.getTime() - PURGE_GRACE_MS);
	// One more than the batch, to tell whether more remain without a second query.
	const candidates = await prisma.demoSession.findMany({
		where: { expiresAt: { lt: cutoff } },
		orderBy: [{ expiresAt: "asc" }, { id: "asc" }],
		take: PURGE_BATCH_SIZE + 1,
		select: { id: true },
	});
	let deleted = 0;
	let failed = 0;
	for (const { id } of candidates.slice(0, PURGE_BATCH_SIZE)) {
		try {
			// The expiry is re-checked in the delete itself, so the statement can only ever remove an eligible demo.
			const result = await prisma.demoSession.deleteMany({ where: { id, expiresAt: { lt: cutoff } } });
			deleted += result.count;
		} catch (error) {
			failed += 1;
			log.error("Failed to delete expired demo session", { demoSessionId: id }, toError(error));
		}
	}
	// A failed demo is still there, so more remain even when the batch wasn't full.
	const remaining = candidates.length > PURGE_BATCH_SIZE || failed > 0;
	log.info("Purged expired demo sessions", { deleted, failed, remaining });
	return { deleted, failed, remaining };
}
```

Deletes run one after another, never in parallel (`Promise.all`): short locks, one connection. The log context holds
only counts and demo session ids, never emails, IP hashes or any other visitor data.

Done when: `npm run checks` passes.

### 3. Purge route
Files: `app/api/maintenance/purge-demos/route.ts` (new), `proxy.ts` (change)

Create the route handler. Export only `POST`: Next.js answers every other method with 405 (installed docs,
`app/getting-started/route-handlers.md`), which is how GET is refused. It reads no request body.

```ts
import { createLogger } from "@kithamm/logger";
import { purgeExpiredDemos } from "@/lib/demo/purge-expired-demos";
import { checkMaintenanceAuth } from "@/lib/maintenance/maintenance-auth";
import { toError } from "@/lib/to-error";

const log = createLogger("maintenanceRoute");

// Called hourly by system cron on the droplet (deploy/demo-maintenance.md). Machine-to-machine, so it authenticates
// itself with a bearer secret and is left out of the proxy matcher (standards §6). nginx also refuses the path to
// anything but localhost.
export async function POST(request: Request): Promise<Response> {
	const auth = checkMaintenanceAuth(request.headers.get("authorization"), process.env.MAINTENANCE_SECRET);
	if (auth !== "ok") {
		// The reason is for the server log only; the caller gets a bare 401 either way.
		log.warn("Refused maintenance call", { reason: auth });
		return new Response(null, { status: 401 });
	}
	try {
		const { deleted, remaining } = await purgeExpiredDemos();
		return Response.json({ deleted, remaining });
	} catch (error) {
		log.error("Demo purge failed", {}, toError(error));
		return new Response(null, { status: 500 });
	}
}
```

The 200 body is exactly `{ "deleted": number, "remaining": boolean }` (no `failed`: that is in the log line).

In `proxy.ts`, add `api/maintenance` to the negative lookahead, right after `api/auth`, and extend the comment above it:

```ts
// Exclude NextAuth's own routes, machine-to-machine routes with their own auth (the maintenance purge), Next
// internals and static files.
source: "/((?!api/auth|api/maintenance|_next/static|_next/image|.*\\.(?:ico|png|jpg|jpeg|gif|webp|svg|avif|txt|xml)$).*)",
```

Change nothing else in `proxy.ts`.

Done when: `npm run checks` passes. With `npm run dev` running and no `MAINTENANCE_SECRET` set,
`curl -i -X POST http://localhost:3000/api/maintenance/purge-demos` answers 401 with an empty body, and
`curl -i http://localhost:3000/api/maintenance/purge-demos` answers 405.

### 4. Deployment documentation
Files: `deploy/demo-maintenance.md` (new), `docs/deployment.md` (change), `docs/data-model.md` (change)

Create `deploy/demo-maintenance.md` with these sections, in this order, in plain prose and code blocks (no tables
needed). Use `<port>` for the app's PM2 `PORT`, as the other deploy files do.

1. **What it does.** One paragraph: `POST /api/maintenance/purge-demos` deletes up to 50 demo sessions expired over an
   hour ago, oldest first, with everything they own, and answers `200 {"deleted": N, "remaining": true|false}`. A bad or
   missing secret gets 401; a database failure gets 500 and the next run tries again. Correctness never depends on cron
   firing: a missed run only leaves dead rows for longer.
2. **The secret.** Generate it with `openssl rand -base64 32` (at least 32 characters, or the route refuses every
   call). Put it in the server's PM2 ecosystem entry under `env_production` as `MAINTENANCE_SECRET`, then
   `pm2 restart /root/ecosystem.config.js --only <pm2-process> --env production --update-env`. Put the same value in a
   header file only the cron user can read, so it never appears on a command line (`ps`) or in the crontab:

   ```bash
   sudo mkdir -p /etc/nama-stay
   printf 'Authorization: Bearer %s\n' '<secret>' | sudo tee /etc/nama-stay/maintenance.header > /dev/null
   sudo chown deploy:deploy /etc/nama-stay/maintenance.header
   sudo chmod 600 /etc/nama-stay/maintenance.header
   ```

   Never commit the value anywhere; `.env.example` holds only a placeholder.
3. **The cron entry.** `/etc/cron.d/nama-stay-maintenance` (owned by root, mode 644), hourly, calling the app directly
   on localhost (PM2 binds it to 127.0.0.1, so it never leaves the box):

   ```
   # Purge demo sessions expired over an hour ago (docs: deploy/demo-maintenance.md in the repo).
   17 * * * * deploy curl -fsS --max-time 120 -X POST -H @/etc/nama-stay/maintenance.header http://127.0.0.1:<port>/api/maintenance/purge-demos > /dev/null 2>&1
   ```

   Note that the results are read with `pm2 logs <pm2-process>` (one `Purged expired demo sessions` line per run with
   `deleted`, `failed` and `remaining`), and that `curl -H @file` needs curl 7.55 or later (Ubuntu 24.04 has it).
4. **The nginx block.** Add this location to the app's vhost (`/etc/nginx/sites-available/nama-stay`), above
   `location /`, then `sudo nginx -t && sudo systemctl reload nginx`. It refuses the path to anything that isn't
   the box itself, so the public hostname (through Cloudflare) always gets 403; the secret is the second layer:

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
5. **Purging by hand.** For example after downtime. Run on the droplet, repeating until `remaining` is false:

   ```bash
   sudo -u deploy curl -sS -X POST -H @/etc/nama-stay/maintenance.header http://127.0.0.1:<port>/api/maintenance/purge-demos
   ```

   and the loop form:

   ```bash
   until sudo -u deploy curl -fsS -X POST -H @/etc/nama-stay/maintenance.header \
   	http://127.0.0.1:<port>/api/maintenance/purge-demos | grep -q '"remaining":false'; do sleep 2; done
   ```

   Running it while the cron run is going is harmless: a demo already deleted is skipped and not counted.

In `docs/deployment.md`:
- Replace the bullet that starts "Needs a periodic cleanup of expired demo sandboxes" with: "Expired demo sessions are
  purged hourly by system `cron` calling `POST /api/maintenance/purge-demos` on localhost with a bearer secret
  (`MAINTENANCE_SECRET`). The nginx vhost refuses that path to anything but localhost. Set-up, the cron line and the
  manual purge: `deploy/demo-maintenance.md`."
- Add `MAINTENANCE_SECRET` to the list of production values in the `env_production` bullet.
- Add a step 6 to "One-time server set-up": "Set up the demo purge: the secret, the cron entry and the nginx
  localhost-only location (`deploy/demo-maintenance.md`)."

In `docs/data-model.md`, replace the sentence "The rows are deleted later by the demo-maintenance purge, which cascades
to everything it owns." with: "The rows are deleted by the hourly demo-maintenance purge
(`lib/demo/purge-expired-demos.ts`) once the demo has been expired for over an hour, 50 per run, oldest first; the
delete cascades to everything it owns, so a demo's data is gone within about two hours of expiry."

Done when: `npm run checks` and `npm run format:check` pass, and `deploy/demo-maintenance.md` holds the cron line, the
nginx block and the manual `curl`.

## Behaviour the tests must cover
- **Eligibility.** With a live demo, one expired 30 minutes ago and one expired 2 hours ago, a run deletes only the
  last. The other two keep every row they own. The boundary: a demo whose `expiresAt` is exactly `now - 1 hour` is not
  purged (strictly more than an hour).
- **Full cascade.** The deleted demo is fully populated: created with `createDemoSession` from
  `lib/demo/create-demo-session.ts` at a past `now`, so it has the template clone, the past week, the owner's starter
  dogs, the regulars' bookings and attendance. Add an owner booking, inbox messages (`DemoEmail`) and `CONTACT_SEND`
  `LoginAttempt` rows for it. After the run, no `User`, `ClassType`, `Instructor`, `WeeklySlot`, `ClassSession`,
  `Dog`, `Booking`, `BookingDog`, `DemoEmail` or `LoginAttempt` row with its `demoSessionId` (or belonging to its
  users) is left. The kept demos' row counts are unchanged.
- **Sign-in and switch attempts untouched.** `LoginAttempt` rows with no `demoSessionId` survive a run.
- **Batch and order.** With more than 50 eligible demos (say 55, with distinct `expiresAt`), one run deletes the 50
  with the oldest `expiresAt` and answers `{ deleted: 50, remaining: true }`. The next run deletes the other 5 and
  answers `{ deleted: 5, remaining: false }`. Exactly 50 eligible: `remaining: false`. None eligible:
  `{ deleted: 0, remaining: false }`.
- **Overlapping runs.** Two runs started together over the same eligible demos delete each demo once, and their
  `deleted` counts add up to the number of demos (an already deleted demo is skipped and not counted, with no error
  logged for it).
- **One failure doesn't stop the run.** When one demo's delete throws, the error is logged with that demo's id, the
  others are still deleted, `deleted` counts only those, `remaining` is true, and the route still answers 200.
- **Database unreachable.** When the first read throws, the route answers 500 with no body detail and logs the error.
- **Auth.** The route answers a bare 401 (empty body) and deletes nothing for: no `Authorization` header; a wrong
  token; a header without the `Bearer ` prefix; `MAINTENANCE_SECRET` unset; `MAINTENANCE_SECRET` shorter than 32
  characters, even when the header carries that exact value. The right secret (32 characters or more) gets 200. The
  body of a 401 is the same whatever the reason.
- **Method.** The route module exports `POST` only (no `GET`), so Next.js refuses GET with 405.
- **Response shape.** A 200 body has exactly the keys `deleted` (number) and `remaining` (boolean).
- **Logs.** One info line per run carrying `deleted`, `failed` and `remaining`, and no emails, names, IP hashes or
  other visitor data.
- **Proxy.** The `proxy.ts` matcher no longer matches `/api/maintenance/purge-demos`, and still matches the pages it
  matched before (for example `/admin`, `/account`).

## Out of scope
- A PM2 worker, an in-process timer, or purging as a side effect of demo creation.
- Regenerating or topping up class sessions.
- Reseeding a shared admin.
- Pruning sign-in and switch `LoginAttempt` rows (they keep their prune-on-write).
- Editing the kit-managed `deploy/nginx-vhost.conf` and `deploy/ecosystem.config.example.js`: the project's own
  additions live in `deploy/demo-maintenance.md`.
- Alerting when runs fail or stop; the logs are read with `pm2 logs`.

## Assumptions
- Route path `/api/maintenance/purge-demos` (the description names no path).
- The cron entry reads the secret from a `600` header file (`/etc/nama-stay/maintenance.header`, passed with
  `curl -H @file`) rather than from an environment variable on the cron line, so the value never shows in `ps` or the
  crontab. This is how the plan reads "in the cron entry's environment".
- Cron runs as the `deploy` user, at minute 17 of each hour, calling the app port on 127.0.0.1 directly. The nginx
  block (localhost-only) protects the public hostname.
- `remaining` is true when the batch had more than 50 candidates or when any delete in the run failed, so a manual
  "repeat until false" loop keeps going while a failing demo is still there.
- A 401 and a 500 have empty bodies.
- A misconfigured secret (unset or too short) and a bad header are logged as a warning with the reason, server-side
  only; neither the header nor the secret is ever logged.
