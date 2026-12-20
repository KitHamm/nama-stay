Reviewer: security
Reviewed commit: 17aee9b9669dfef42b039407a8fb88dbd09ffe59
Scope: re-review since 5e12739dd39e7d10c952b99b61a6093d56b0ccb6
Blocking: 0
Advisory: 0

# Security review: Contact form, round 2

## Summary

I reviewed the round 1 feedback changes. They are the control-character check on `name` (`lib/contact/contact-form.ts`),
"Send another message" and the expired-session return link (`app/contact/_components/ContactForm.tsx`), the JSON-LD
on `/contact` (`app/contact/page.tsx`, `lib/content/contact.ts`), and the header change that moves a signed-in visitor's
account actions into the drawer at every width (`components/SiteHeader.tsx`, `components/MobileMenu.tsx`). I found
nothing blocking. The JSON-LD is built only from static, fictional content, and `<` is escaped before it reaches
`dangerouslySetInnerHTML`, so it can't break out of the script tag. "Send another message" only fills the form again
with the name and address the visitor just sent, taken from their own action result. The Server Action is unchanged, so
the session check, `demoSessionId` scoping and rate limit still apply to every later send.

## Previous findings

None: round 1 had no blocking findings.

## Resolved advisories

- Name may contain line breaks and goes into the From header of the studio copy

## Findings

No findings.

## Working well

- The expired-session link now uses `signInReturnPath(CONTACT_PATH)`, a fixed internal path. `/sign-in` still runs
  `next` through `safeNextPath`, so this adds no open-redirect surface.
- Moving the account actions into the drawer changes only where they appear. Sign out and the role switch are still the
  same Server Actions with their own server-side checks, and the drawer still remounts on `user.id`, so it never shows
  the previous login.
