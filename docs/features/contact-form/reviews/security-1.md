Reviewer: security
Reviewed commit: 5e12739dd39e7d10c952b99b61a6093d56b0ccb6
Scope: full review since ba39a2657d700405655e938edf50bf110611e4c4
Blocking: 0
Advisory: 2

# Security review: Contact form, round 1

## Summary

I reviewed the new entry points: the `/contact` page (`app/contact/page.tsx`) and the `sendContactMessage` Server Action
(`app/actions/contact.ts`). I traced them through `lib/dal`, `lib/auth/login-throttle.ts` (`claimContactSend`), the
demo inbox mailer and the `LoginAttempt` migration. The action checks the session before doing anything else. It takes
`demoSessionId` only from the session, never from the form, so a visitor can't write into another demo's inbox. Input
is validated on the server with Zod, with length limits. The rate limit is per demo session and per hashed IP, under
advisory locks, and the logs carry ids only. I found nothing blocking. Both advisories are about the planned
real-email swap (v2), where the visitor-typed name and address would leave the server.

## Findings

### [ADVISORY] Name may contain line breaks and goes into the From header of the studio copy

**File:** `lib/contact/contact-form.ts:L27`
**Area:** public site (contact form)
**Criterion:** Security
**Impact:** Tiny: one schema refinement and a test

`name` is trimmed only at its ends, so an internal `\r\n` or other control characters pass validation. The action then
uses it as `from.name` (`app/actions/contact.ts:L64`, `L67`) and in the auto-reply greeting. Today it is only stored in
`DemoEmail` and rendered by React, which escapes it, so there is no attack now. When the `real-email-provider` mailer
lands, a display name with CR/LF is a classic header-injection vector, depending on the provider's SDK. Reject control
characters now, so the mailer contract never carries them:

```ts
name: z
	.string({ error: NAME_REQUIRED })
	.trim()
	.min(1, { error: NAME_REQUIRED, abort: true })
	.max(CONTACT_NAME_MAX, { error: NAME_TOO_LONG })
	.regex(/^[^\p{Cc}]*$/u, { error: NAME_REQUIRED }),
```

### [ADVISORY] Auto-reply goes to an unverified, visitor-typed address with the visitor's text echoed

**File:** `app/actions/contact.ts:L74`
**Area:** public site (contact form)
**Criterion:** Security
**Impact:** Small: a note in the real-email-provider item, or drop the echoed message there

The auto-reply is sent to whatever address the visitor typed, and it quotes their message in full
(`contactAutoReplyEmail`). In the demo inbox this is harmless: the reply lands in the sender's own demo session. Once a
real provider is used, anyone who can create a demo session could send up to 5 studio-branded emails per 15 minutes per
IP, with up to 2000 characters of their own content, to any third party (contact-form spam relay). Record this in the
`real-email-provider` feature: send the auto-reply only to the demo login address, or leave the message out of it, or
drop the auto-reply for real email.

## Working well

- `claimContactSend` runs the count and the insert in one transaction, under two advisory locks taken in a fixed order.
  So parallel submits can't slip past the limit, and they can't deadlock. The lock keys are prefixed, so they never
  collide with sign-in's locks.
- The honeypot is checked after the rate limit and returns the normal success, so a bot gets no signal. All logging
  in the action is ids only, never name, email or message.
