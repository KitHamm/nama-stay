# Release review checklist (this project)

The release reviewer in `/release-main` works through these after its generic checks (authorization boundary, migrations, config, doc drift,
open findings, public exposure). Put what is specific to this project here: the places where a mistake costs real
money, leaks data or is hard to undo. Number the items; the report refers to them as P1, P2, ...

Delete the examples and write your own. An empty list is fine.

## Items

<!-- Examples, from projects that used this:

1. **Money paths.** Stripe webhook: raw body untouched, signature checked, idempotent. Refunds, manual payments,
   deposit constants, invoice numbering and VAT split: look for any path that can double-record or skip a transaction.
2. **Owner scope.** Owner-portal code must filter by the caravans that owner owns, never by an id from the request.
3. **Anonymisation.** Erasing a customer must leave bookings and invoices intact but strip every personal field,
   including audit logs and email outbox rows.
4. **Auth tests.** `npx vitest run` in `apps/dashboard` passes, including `dal-gate.test.ts` and `page-gate.test.ts`.

-->
