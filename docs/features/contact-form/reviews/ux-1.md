Reviewer: ux
Reviewed commit: 5e12739dd39e7d10c952b99b61a6093d56b0ccb6
Scope: full review since ba39a2657d700405655e938edf50bf110611e4c4
Blocking: 0
Advisory: 3

# UX review: contact-form, round 1

## Summary

I walked the signed-in and signed-out journeys through `app/contact/page.tsx`, `app/contact/_components/ContactForm.tsx`, `StudioDetails.tsx`, `app/actions/contact.ts` and the FAQ card and nav links. Every journey in `description.md` completes. Errors keep the typed values, focus moves to each result, the button is disabled and busy while sending, and the layout stacks to one column on a phone. I found nothing blocking, only small polish items.

## Findings

### [ADVISORY] Contact > after success: no way to send another message without reloading

**File:** `app/contact/_components/ContactForm.tsx:40`
**Area:** public site (`app/contact`)
**Criterion:** UX
**Impact:** Small: one file, one button and a test

When `state.ok` is true the form is replaced by the success alert and no control brings it back. Someone who forgot a detail has to reload the page. The description only asks for "Back to the studio" and "Open demo inbox", so this is not a requirement. A quiet "Send another message" button would help, for example one that resets the state.

### [ADVISORY] Contact > expired session: the recovery link sits below the title as a bare link

**File:** `app/contact/_components/ContactForm.tsx:68`
**Area:** public site (`app/contact`)
**Criterion:** UX
**Impact:** Tiny: one line

For `EXPIRED` the alert offers "Create a new demo account" as a plain link, and the typed message is lost once the visitor follows it. The description accepts this ("as other signed-in forms do"). Pointing the link back at the contact page with `signInReturnPath(CONTACT_PATH)` would put them back on the form afterwards. I could not confirm that `/sign-in` does not already do this.

### [ADVISORY] Contact > honeypot: field is kept off-screen but can still be filled by autofill tools

**File:** `app/contact/_components/ContactForm.tsx:81`
**Area:** public site (`app/contact`)
**Criterion:** Accessibility
**Impact:** Tiny: no change needed unless a report comes in

The honeypot is `aria-hidden`, `tabIndex={-1}` and `autoComplete="off"`, as specified. Some password managers still fill hidden text inputs named like `company_website`. A real visitor would then see the normal success but nothing would arrive in the inbox, and they would have no signal. This is unlikely, and the description chose that design, so I am only noting it.

## Journeys walked

- Signed-in owner or admin sends a valid message: completes. The button shows "Sending" and is disabled, then the success alert takes focus, with "Back to the studio" and "Open demo inbox".
- Signed-in submit with mistakes: completes. The error summary takes focus, each field shows its error, and the values are kept because they are controlled state.
- Rate limited or send failure: completes. The form-level alert takes focus and the values are kept.
- Session expired or not authorised: completes. The alert carries a sign-in link.
- Signed-out visitor: completes. The info alert and "Sign in" button return to /contact, and the studio details are shown.
- Reaching the page: completes from the guest and owner navs, the footer and the FAQ card. It is not in the admin nav, as specified.
- Phone (375px): the grid is one column below `md`, the form comes first and the details aside follows. No problems found.

## Working well

- The result states are consistent. Focus is managed for success, the summary and the alert, and fields keep their values through every failure.
- The signed-out prompt explains why sign-in is needed, and the studio details stay readable without it.
