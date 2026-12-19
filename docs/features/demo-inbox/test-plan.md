Tests written up to: 04298e12cae6ce1a1ef67abd037fec70d8b011df

## Covered
- Nav lists with Inbox (owner before My account, admin after Studio admin, none for guests), inbox no longer "unbuilt" (existing tests updated as the plan says) - `__tests__/unit/lib/site/navigation.test.ts`, `__tests__/unit/components/SiteHeader.test.tsx` (unit)
- Confirmation and cancellation email builders, London time either side of the clock change, Doga text, dog name joining - `__tests__/unit/lib/email/booking-emails.test.ts` (unit)
- `formatAddress`, `inboxPreview`, `sentLabel` - `__tests__/unit/lib/email/inbox-copy.test.ts` (unit)
- Mailer saves a message, 100-message cap, other demo untouched, concurrent sends, cascade delete - `__tests__/integration/lib/email/demo-inbox-mailer.test.ts` (integration)
- Booking and cancel emails, refusals send nothing, mailer throw/reject keeps the commit, ids-only logging - `__tests__/integration/app/actions/booking-emails.test.ts` (integration)
- Inbox DAL scoping, order, shared read state between owner and admin, 404-style null for other demos, `markEmailRead` once-only and no-op cases - `__tests__/integration/lib/dal/inbox.test.ts` (integration)
- Signed-out and expired reads fail before any Prisma call - `__tests__/unit/lib/dal/inbox.test.ts` (unit)
- `/inbox`, `/inbox/[id]`, error boundary, MarkRead, escaped markup - `__tests__/unit/app/inbox/page.test.tsx` (unit)
- `requireUserPage` with a path, `needsAnySignIn`, `signInReturnPath`, proxy `authorized` for /inbox - `__tests__/unit/lib/dal/index.test.ts`, `__tests__/unit/lib/auth/landing.test.ts`, `__tests__/unit/auth.config.test.ts` (unit)

## Not covered
- Axe checks of /inbox and /inbox/[id] at phone and desktop sizes - Playwright journey needs a production build and was not written in this run
- The `docs/data-model.md` section - documentation, not testable

## Failing on purpose
- none
