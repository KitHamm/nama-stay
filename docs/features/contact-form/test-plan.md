Tests written up to: d0340a88a2778a7582fb0bf3d4e65e0f13f705d2

## Covered
- Nav lists (guest, owner, footer Studio: Contact after FAQ; not in admin nav) - `__tests__/unit/lib/site/navigation.test.ts`, `__tests__/unit/components/SiteHeader.test.tsx`, `__tests__/unit/components/SiteFooter.test.tsx` (unit, updated: Contact no longer an "unbuilt page")
- FAQ "Another question?" card and link - `__tests__/unit/app/pages.test.tsx` (unit, updated)
- Validation rules, boundaries, CRLF counting, honeypot reader - `__tests__/unit/lib/contact/contact-form.test.ts` (unit)
- Email builders (paragraphs, subject 47/48/49, emoji, studio copy, auto-reply) - `__tests__/unit/lib/contact/contact-emails.test.ts` (unit)
- Action: authorization, validation, order, send addressing, honeypot, failures, ids-only logs - `__tests__/unit/app/actions/contact.test.ts` (unit)
- Action against the database: two inbox rows, scoping, demoSessionId ignored, limit of 5 per demo and per IP, window and prune, parallel sends, honeypot, mailer failures - `__tests__/integration/app/actions/contact.test.ts` (integration)
- Form behaviour (prefill, errors, focus, pending, success, expired, honeypot attributes) - `__tests__/unit/app/contact/_components/ContactForm.test.tsx` (unit)
- Page (signed out prompt, signed in form, header copy, studio details) - `__tests__/unit/app/contact/page.test.tsx` (unit)
- Axe: /contact signed out, signed in, and with the error summary - `__tests__/a11y/public-pages.spec.ts`, `__tests__/a11y/signed-in.spec.ts` (written, not run here; the gate runs them)
- Round 1: Send another message (button, form restored with name and email kept, message empty and focused, second send fails or succeeds alone) and the expired-session link to `/sign-in?next=%2Fcontact` (existing test updated) - `__tests__/unit/app/contact/_components/ContactForm.test.tsx` (unit)
- Round 1: one LocalBusiness JSON-LD script on /contact, signed in and out, no raw `<` - `__tests__/unit/app/contact/page.test.tsx` (unit)
- Round 1: name with line break or tab refused, ordinary spaces accepted - `__tests__/unit/lib/contact/contact-form.test.ts` (unit)
- Round 1: signed-in account actions only in the drawer, menu button always shown; guest header unchanged; `MobileMenu wide` - `__tests__/unit/components/SiteHeader.test.tsx` (name tests updated to "Signed in as ..."), `__tests__/unit/components/MobileMenu.test.tsx` (unit)
- Round 1: admin role switch opens the drawer at every width - `__tests__/a11y/signed-in.spec.ts` (updated, not run here)

- Round 2: control-character name shows its own message "Your name can't contain line breaks or hidden characters." (existing three cases updated, as feedback #10 asks) - `__tests__/unit/lib/contact/contact-form.test.ts` (unit)
- Round 2 #11 is a description note only, no test.

## Not covered
- Sign-in return to /contact after the prompt's button - e2e journey not built; only the link target is unit tested.
- Sent times in Europe/London - existing inbox behaviour, already tested there.

## Failing on purpose
- none
