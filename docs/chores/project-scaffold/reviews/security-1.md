Reviewer: security
Reviewed commit: 87cef1b4184c742d1c6d3582e7966145d0f5d618
Scope: full review since feb6fcfb30fce95511d405e98158ee58cda31af3
Blocking: 0
Advisory: 3

# Security review: project scaffold, round 1

## Summary

I reviewed the auth scaffold (`auth.ts`, `auth.config.ts`, `proxy.ts`, `app/api/auth/[...nextauth]/route.ts`,
`lib/dal/index.ts`, `types/next-auth.d.ts`), the Prisma schema, migration and seed, `next.config.ts`, `.gitignore` and
the test utilities. There is no protected data and no user input path yet apart from the Auth.js Credentials endpoint,
and the chore defers throttling and the sign-in flow to `demo-auth`, so nothing blocks. The thing that matters most is
that `/api/auth/callback/credentials` is already live with no throttle and the `jwt` callback never re-checks the
account. `demo-auth` has to add both before anything is deployed.

## Findings

### [ADVISORY] Credentials endpoint is live with no throttle; demo-auth must land it in `authorize`

**File:** `auth.ts:L18-L27`
**Area:** auth scaffold (single app)
**Criterion:** Security, Project standards (§6)
**Impact:** Medium: belongs to demo-auth, with a test that calls `authorize` directly

Auth.js serves `POST /api/auth/callback/credentials` as soon as this route exists, and `proxy.ts` excludes `api/auth`.
So any deployed build of this commit lets anyone try passwords as fast as bcrypt allows (cost 12). The code comment
and the chore both defer throttling to `demo-auth`, so this is not blocking here. When `demo-auth` is built, the
throttle and failure recording must go inside `authorize` (standards §6), not only in the sign-in Server Action. It
also needs a test that calls `authorize` directly and shows the throttle holds. The same feature should check that
the sign-in action's `callbackUrl` is same-origin. Auth.js's default `redirect` callback already does this; keep it
and don't override it loosely.

### [ADVISORY] `jwt` callback never re-checks the account against the database

**File:** `auth.ts:L31-L42`
**Area:** auth scaffold (single app)
**Criterion:** Security, Project standards (§6)
**Impact:** Small: one callback plus a unit test

§6 asks Credentials apps to re-check the account in the `jwt` callback every few minutes, so a deleted or changed user
is cut off. As written, `userId` and `role` are copied into the token once at sign-in and trusted for the whole 24-hour
`maxAge`. That will matter once `demo-maintenance` purges sandbox owners after 24 hours, and if the shared admin
account is ever reseeded with a different id or role. A stale token would keep passing `requireOwner()` or
`requireAdmin()` for a user who no longer exists. `session` also falls back to `id: ""` and casts `token.role` without
checking it. It would be safer to fail closed:

```ts
async jwt({ token, user }) {
	if (user) {
		token.userId = user.id;
		token.role = user.role;
		token.checkedAt = Date.now();
		return token;
	}
	if (!token.userId) return null;
	if (Date.now() - (token.checkedAt ?? 0) > 5 * 60_000) {
		const current = await prisma.user.findUnique({ where: { id: token.userId }, select: { role: true } });
		if (!current) return null; // signs the user out
		token.role = current.role;
		token.checkedAt = Date.now();
	}
	return token;
},
```

This is not listed as deferred in the chore, so `demo-auth` should pick it up explicitly.

### [ADVISORY] Credential inputs have no maximum length

**File:** `auth.ts:L8`
**Area:** auth scaffold (single app)
**Criterion:** Security
**Impact:** Tiny: one line, no behaviour change

`credentialsSchema` caps neither field. bcrypt only uses the first 72 bytes of the password, and the email is sent
straight to a Prisma lookup. Bounding both makes the server-side validation explicit and rejects oversized posts
before any bcrypt work:

```ts
// before
z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1) });
// after
z.object({ email: z.string().trim().toLowerCase().max(254).email(), password: z.string().min(1).max(128) });
```

## Working well

- `authorize` compares against a cost-12 dummy hash for unknown emails and returns a generic `null`, so the endpoint
  doesn't reveal through timing or responses whether an account exists. The provider-free `auth.config.ts` keeps
  bcrypt and Prisma out of `proxy.ts`.
- `lib/dal/index.ts` is `server-only`, caches `auth()` per request and checks the role before any Prisma call (the
  unit tests show it). The integration-test guard in `__tests__/utils/env.mts` refuses any database that isn't a local
  `_test` one, so `TRUNCATE` can't reach real data.
