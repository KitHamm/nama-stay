Tests written up to: 9d331c7abb9816c9d5b4f3f585b84fb4d84790c7

Follow-up (feedback #10): the formatting-only hunks in `authorize.test.ts` and `SiteFooter.test.tsx` were reverted to origin/dev. No assertion changed.

## Covered
- Owner nav lists My dogs after Timetable (owner only, not guest or admin) - `__tests__/unit/lib/site/navigation.test.ts`, `__tests__/unit/components/SiteHeader.test.tsx` (unit; existing tests updated as the plan says)
- Validation: trimming, whitespace as empty, every length and range boundary, age digits only, avatar 0 to 7, one message per field, notes null - `__tests__/unit/lib/dogs/dog-form.test.ts` (unit)
- Flash message building and rejection of malformed cookies - `__tests__/unit/lib/dogs/flash.test.ts` (unit)
- Age wording, cap constants and messages - `__tests__/unit/lib/dogs/dog-rules.test.ts` (unit)
- /dogs paths need the owner role: proxy redirect with `next`, `requiredRole`, `safeNextPath` refusing them for the admin - `__tests__/unit/auth.config.test.ts`, `__tests__/unit/lib/auth/landing.test.ts` (unit)
- Starter dog definitions in the template - `__tests__/unit/lib/studio/template.test.ts` (unit)
- DogAvatar decorative or labelled - `__tests__/unit/components/DogAvatar.test.tsx` (unit)
- Confirm dialog: title, body, Keep dog, Escape, confirm, backdrop, focus return, busy trigger - `__tests__/unit/components/ui/ConfirmDialog.test.tsx` (unit)
- Avatar picker, dog card, flash (cookie deleted, live region), error boundary - `__tests__/unit/app/dogs/_components/*.test.tsx`, `__tests__/unit/app/dogs/error.test.tsx` (unit)
- Dog form: initial values, submission, error summary and focus, aria-invalid, gone and expired alerts, other failures, busy state, remove dialog flow - `__tests__/unit/app/dogs/_components/DogForm.test.tsx` (unit)
- List, add and edit pages: cards, empty state, cap note at 10, flash, 404 for a missing dog, owner gate - `__tests__/unit/app/dogs/page.test.tsx` (unit)
- Actions against `postgres_test`: missing, expired and admin sessions; create (trim, scope, flash, redirect, validation, cap, removed dogs, concurrency, db failure); update and remove (own, other owner, other demo, regular's dog, removed, bad ids, second removal, db failure); logs hold no names, breeds or notes - `__tests__/integration/app/actions/dogs.test.ts` (integration)
- Dogs DAL: only the signed-in owner's live dogs, oldest first, find returns null for removed, missing, other owner and other demo, fails closed for no session or the admin - `__tests__/integration/lib/dal/dogs.test.ts` (integration)
- Starter dogs: Biscuit then Juniper, none for the admin, atomic with demo creation, cascades on demo or login delete, required demo session, regulars' dogs fit the model - `__tests__/integration/lib/demo/starter-dogs.test.ts` (integration)
- Accessibility with axe: /dogs with dogs and empty, /dogs/new (also with the error summary), the edit page and the open remove dialog, Escape returns focus - `__tests__/a11y/signed-in.spec.ts` (a11y, desktop and phone, passing)
- Unsaved-changes guard (feedback 5): link click detection, beforeunload, confirm and decline, no second prompt, cleanup; the form asks once a value differs and not when clean or reverted - `__tests__/unit/lib/site/unsaved-changes.test.tsx`, `__tests__/unit/app/dogs/_components/DogForm.test.tsx` (unit)
- Error boundary links back to /dogs (feedback 6) - `__tests__/unit/app/dogs/error.test.tsx` (unit)
- LiveStatus clears the region on unmount so a repeated flash is announced again - `__tests__/unit/components/LiveStatus.test.tsx` (unit)

## Not covered
- Styling-only fixes (feedback 7 to 9: form title layout, cap note width, avatar hover) and class-name tidying - visual, no behaviour to assert

- Soft delete of a dog that bookings reference, and cancelling its upcoming bookings - class-booking, the Booking model doesn't exist yet
- Signed-out redirect and the admin's owner-page notice through the real page components (the redirect is the DAL's `requireOwnerPage`, covered in `__tests__/unit/lib/dal/index.test.ts`, and the proxy rule above)
- A real browser's modal dialog focus trap (jsdom mocks `showModal`); the a11y spec covers open, Escape and focus return in Chromium

## Failing on purpose
- none
