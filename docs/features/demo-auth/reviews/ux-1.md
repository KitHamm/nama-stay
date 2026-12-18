Reviewer: ux
Reviewed commit: 51094a2d666a70490a13af853b6051393e709f87
Scope: full review since 99ae31fc458d71bbd4527acc27853859830390f1
Blocking: 0
Advisory: 4

# UX review: demo-auth, round 1

## Summary

I walked the create-demo, sign-in, role-switch, landing, expiry and sign-out journeys through `app/sign-in/_components/*`, `app/actions/auth.ts`, `components/SiteHeader.tsx`, `components/SwitchRoleButton.tsx` and the shared UI kit. Every journey in `description.md` can be completed. Pending states, disabled buttons, the error summary with focus, and the throttle, limit, full and expired messages are all present. The main weakness is that the show-once credentials are easy to lose, because the header stays live above them.

## Findings

### [ADVISORY] Create demo > show-once credentials: header buttons and the back button discard the password with no warning

**File:** `app/sign-in/_components/SignInPanel.tsx:21`
**Area:** `app/sign-in`, `components/SiteHeader.tsx`
**Criterion:** UX
**Impact:** Small: one component, optional `beforeunload` guard

The credentials exist only in client state (`useActionState`). While they are shown, the header still offers "Switch to studio admin" and "Sign out". Either one navigates away, and so do the back button and a refresh. The password is then gone, and a visitor who signed out can't sign back in. `description.md` accepts "lost password means a new demo account", so this is not blocking. A `beforeunload` prompt while the credentials view is mounted would help. So would a note on the page: "Don't leave this page until you've saved these."

### [ADVISORY] Create demo > show-once credentials: no copy control, and the password is not marked as selectable text

**File:** `app/sign-in/_components/DemoCredentials.tsx:38`
**Area:** `app/sign-in`
**Criterion:** UX
**Impact:** Small: one component

The visitor has to select a random password by hand to save it, which is awkward on a phone. A "Copy password" button, with a polite status message when it works, would make the one-time step much easier. A `select-all` class on the three values is a cheaper first step.

### [ADVISORY] Header > phone width: sign-out, role switch and status text wrap into up to three rows

**File:** `components/SiteHeader.tsx:19`
**Area:** `components/SiteHeader.tsx` (temporary header)
**Criterion:** UX
**Impact:** Small: layout only

At 375px the logo, "Signed in as ...", the switch button and the sign-out button all wrap, and they stay usable. The role-switch error `<p>` is right-aligned under a narrow button and could wrap badly. The description says public-pages replaces this header, so only note it for that feature. Tap targets are 44px minimum (`min-h-11`), which is fine.

### [ADVISORY] Sign in > failed attempt: a generic error does not return the cursor to the password field

**File:** `app/sign-in/_components/SignInForm.tsx:19`
**Area:** `app/sign-in`
**Criterion:** Accessibility
**Impact:** Tiny: one line

On a wrong-password response, focus moves to the alert banner and the password is cleared. That is acceptable and matches the design. Adding `aria-describedby` from the form to the banner, or moving focus to the password input after the announcement, would save a Tab press for keyboard users. This is optional.

## Journeys walked

- Create a demo account: completes. Pending label and disabled button, then the credentials once, signed in as owner, "Continue to my account" leads to `/account`. Limit, cap and throttle errors show a warning banner and the page stays usable.
- Sign in with email and password: completes. Email is kept, the password is cleared, the error summary takes focus, the generic and throttled messages show, and `next` is restored only when safe.
- Switch role: completes. Pending label, error shown inline, redirect to the other role home, expired sessions go to `/sign-in?expired=1`.
- Sign out and sign back in with saved details: completes.
- Expiry: completes. The proxy and the session callback redirect to `/sign-in` with the expired notice.
- Protected page while signed out: completes. The `need` notice shows on `/sign-in`.
- Phone (375px) and keyboard: no blocking issue. Fields have labels, errors are tied to fields through `aria-describedby`, and focus styles exist.

## Working well

- Every pending state disables its button and changes the label, so double submits are not possible.
- The error messages are plain and in one place (`lib/auth/messages.ts`). The error summary links focus the right field.
