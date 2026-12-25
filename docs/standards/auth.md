# Sign-in and authorization

## Auth provider is app-specific

Choose per app and record it in the project's `CLAUDE.md`:

| Provider | Used for |
| --- | --- |
| Email and password | Admin-only dashboards |
| OAuth (Google), locked to one allowed email | Single-owner tools |
| Magic link by email | Customer and client portals |

## Which library

| Project | Library |
| --- | --- |
| Already uses NextAuth | Keep it. It still gets security fixes, and nothing needs moving |
| New, with a database | **Better Auth** |
| New, sign-in but no database | NextAuth v5 beta, with JWT sessions |

NextAuth (Auth.js) is now looked after by the Better Auth team, who recommend Better Auth for new projects. The first
project to use it is Kit's trial of it: note anything these rules get wrong in that project's `CLAUDE.md`, and tell Kit.

**With either library:**

- Throttle sign-in where the library itself handles the request, not only in a Server Action: both answer on their own
  `/api/auth/*` routes, which anyone can post to directly. Add a test that shows the limit holds there.
- Failure messages never say whether an account exists, and a redirect after sign-in only goes to a path on this site.
- Single-owner apps reject anyone but the allowed email when they sign in **and** in the DAL.
- Roles are a field on `User` (`ADMIN`, `CUSTOMER`, …). A capability like "seller" is layered on top of a user, not a
  mutually exclusive role.

## Better Auth

- Set up as its docs for Next.js and Prisma say: `lib/auth.ts` with `prismaAdapter`, the `app/api/auth/[...all]/route.ts`
  handler, and `npx auth@latest generate` for its tables, followed by an ordinary Prisma migration.
- Sessions are rows in the database, so removing one signs that user out. Leave the cookie cache off: with it, a revoked
  session keeps working until the cached copy expires.
- The DAL reads the session with `auth.api.getSession({ headers: await headers() })`. `getSessionCookie` only sees that a
  cookie is there and proves nothing: use it at most in `proxy.ts`, to redirect early.
- `nextCookies()` is the last plugin, so sign-in and sign-out work from Server Actions.
- Its rate limiter is on in production and kept in memory, which is right for one PM2 process. Tell it where the
  visitor's address is: nginx sets `X-Real-IP` itself, whereas a visitor can send their own `X-Forwarded-For`. Calls made
  through `auth.api` in server code are not limited, so a Server Action that signs in needs its own limit.

  ```ts
  emailAndPassword: { enabled: true, disableSignUp: true }, // sign-up off unless the project has it
  rateLimit: { customRules: { "/sign-in/email": { window: 60, max: 5 } } },
  advanced: { ipAddress: { ipAddressHeaders: ["x-real-ip"] } },
  ```

## NextAuth

- Auth.js v5: export `{ handlers, auth, signIn, signOut }` from `auth.ts`. Config is `satisfies NextAuthConfig`.
- Split a provider-free `auth.config.ts` (pages, `trustHost: true`, `authorized` callback) from `auth.ts` (which
  adds providers/Prisma/bcrypt), so `proxy.ts` doesn't bundle them. `trustHost: true` because nginx always
  fronts the app.
- Env vars use the v5 names: `AUTH_SECRET`, `AUTH_URL` (prod only), plus provider vars. Auth.js reads them
  automatically — don't pass `secret:` explicitly, and don't use the `NEXTAUTH_*` names.
- Credentials: JWT sessions with a bounded `maxAge`, re-check the account against the database every few
  minutes in the `jwt` callback so a disabled user is cut off, throttle login attempts, always run a bcrypt
  compare against a dummy hash for unknown emails (no timing leak), generic failure messages, and guard the
  post-login `callbackUrl` against open redirects.
- The `jwt` re-check can only refresh its timestamp where the cookie can be saved, and Server Components can't
  save it. Once the interval has passed it effectively runs on every request until a Route Handler, Server
  Action or middleware saves the cookie. That is fine.
- **Enforce login throttling and failure recording in the Credentials `authorize` callback, not in the login
  Server Action.** Auth.js serves `/api/auth/callback/credentials` itself, so a control placed only in the
  action can be bypassed by posting to that endpoint. The action may keep a pre-check for a friendlier
  message, but must not be the only check. Add a test that calls `authorize` directly and shows the throttle
  holds.
- OAuth single-owner apps: the `signIn` callback is where to reject everyone but the allowed email.

## The data access layer (DAL) is the authorization boundary

`lib/dal` (or `lib/dal.ts` for a small app; in a monorepo, shared parts go in a `packages/` package) contains
`require*()` helpers — `requireAdmin()`, `requireUser()`, `requireOwner()`, `requireCustomer()` — that call
the library's session lookup and reject when there is no session or the session lacks the scope (including row-level scope such
as "this seller's orders only").

- **Every Server Action, page, layout and route handler that reads or mutates protected data calls the DAL
  first.** Not the proxy — the DAL. There are no exceptions, including read-only pages and "harmless" reads.
  Server Actions are addressable by id independent of the page rendering them, so a page-level check never
  protects them.
- DAL files import `"server-only"`. Wrap the session lookup in React `cache()` so repeated calls in one
  request cost one lookup.
- Two call shapes, same check underneath:
  - **In Server Actions:** `requireAdmin()` returns a session or an `ActionResponse` error
    (`err("You must be signed in.", "NOT_AUTHORIZED")`), narrowed with `isDalError()` and returned directly.
  - **In pages, layouts and reads:** the helper redirects to sign-in or throws, so the page never renders
    without a session. A protected route group's `layout.tsx` calls it as well, as a belt-and-braces check.
- When both a session-gated surface and a non-session consumer (a bearer-token API, an MCP endpoint) need the
  same reads, keep pure reads in `lib/queries/` (no auth) and wrap them in `lib/dal/` functions that call
  `require*()` first.
- Row-level scope belongs in the DAL too (`where: { ownerId: session.userId }`), so a valid session still
  can't reach another user's rows.

## `proxy.ts` is only the safety net

Keep it: it redirects unauthenticated requests to the sign-in page early and gives defense in depth. But
its matcher has to carve out exceptions, so it must never be the only check.

With NextAuth:

```ts
import NextAuth from "next-auth";
import { authConfig } from "@/auth.config";

const { auth } = NextAuth(authConfig);   // provider-free instance
export { auth as proxy };

export const config = {
	// Exclude NextAuth's own routes, Next internals, machine-to-machine routes with their own auth,
	// and static files — otherwise next/image's internal fetch of /logo.webp is redirected to the login page.
	matcher: ["/((?!api/auth|_next/static|_next/image|.*\\.(?:ico|png|jpg|jpeg|gif|webp|svg|avif|txt|xml)$).*)"],
};
```

When a route is excluded from the matcher (a bearer-token API), it **must** authenticate itself — use a
`timingSafeEqual` comparison against the secret, validate the body with Zod, cap the body size, and
rate-limit if it's public-facing.

## Setting it up

The library (above) with its route handler, `proxy.ts` with the static-file matcher exclusions, and `lib/dal` with
`requireAdmin`/`requireUser`. Add a test that an unauthenticated call is rejected. For NextAuth, that is `next-auth@beta`,
`auth.ts` + `auth.config.ts` and the `[...nextauth]` route.

## Also

- **Sanctioned cast:** the NextAuth Prisma adapter cast (comment the library type mismatch).
