Reviewer: code
Reviewed commit: 17aee9b9669dfef42b039407a8fb88dbd09ffe59
Scope: re-review since 5e12739dd39e7d10c952b99b61a6093d56b0ccb6
Blocking: 0
Advisory: 1

# Code review: contact form, round 2

## Summary

I reviewed the round 1 changes: the control-character rule in `lib/contact/contact-form.ts`, "Send another message" and the recovery link in `app/contact/_components/ContactForm.tsx`, the JSON-LD in `app/contact/page.tsx` and `lib/content/contact.ts`, the `StudioDetails.tsx` spacing, and the header rework in `components/SiteHeader.tsx` and `components/MobileMenu.tsx`. Each ticked request is carried out correctly and I found nothing blocking. Request 2 and the decision on request 5 are docs, which are out of scope here.

## Previous findings

Round 1 had no blocking findings.

## Findings

### [ADVISORY] Control-character error reuses the "name required" message

**File:** `lib/contact/contact-form.ts:L33`
**Area:** `app/contact` (contact form)
**Criterion:** UX
**Impact:** Tiny: one message constant

A name with a control character (for example pasted with a line break) shows the NAME_REQUIRED text although the field is filled in. Kit's request named that message, so this is not blocking. A clearer message such as "Use letters, numbers and spaces only" would stop a visitor wondering why a filled field is "required".

## Against the description

- Feedback 1 (control characters in name, with test): met.
- Feedback 3 (Send another message, with test): met. The round remounts with a fresh action state, keeps name and address, empties the message and focuses it.
- Feedback 4 (recovery link uses `signInReturnPath(CONTACT_PATH)`): met.
- Feedback 6 and 7 (placeholder label and facts spacing): met.
- Feedback 8 (owner header at lg): met. Signed-in account actions moved to the drawer, which stays available at every width through `wide`. The drawer's effect skips the close-on-wide listener correctly.
- Feedback 9 (LocalBusiness JSON-LD from `STUDIO_DETAILS`, with `<` escaped, markings kept): met.
- Original description requirements: still met; nothing in the new diff changes the action, throttle or schema.

## Working well

- The JSON-LD is built from the same `STUDIO_DETAILS` as the visible aside and escapes `<`, so the two cannot drift and the tag cannot be broken out of.
- The "Send another message" remount by `key` avoids resetting state in an effect, and the new tests cover the header, menu and form changes.
