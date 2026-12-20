Reviewer: code
Reviewed commit: 5e12739dd39e7d10c952b99b61a6093d56b0ccb6
Scope: full review since ba39a2657d700405655e938edf50bf110611e4c4
Blocking: 0
Advisory: 0

# Code review: contact form, round 1

## Summary

I reviewed the contact action (`app/actions/contact.ts`), the throttle change in `lib/auth/login-throttle.ts`, the schema and migration, the form and page under `app/contact/`, the email builders, the navigation and FAQ changes, and the tests. The code follows the description's order of checks (session, validation, rate limit, honeypot, send). The throttle claim runs in one transaction under advisory locks, and the studio copy and the best-effort auto-reply are separate sends. I found nothing blocking.

## Findings

No findings.

## Against the description

- /contact page, form when signed in, sign-in prompt when signed out, details aside: met (`app/contact/page.tsx`).
- Order of checks (session, validation, rate limit, honeypot, send): met.
- Fields, trimming, limits and CRLF normalisation: met (`lib/contact/contact-form.ts`).
- Rate limit per demo session and per IP, with advisory locks, pruned on write: met (`claimContactSend`).
- New throttle kind and demo session link, cascade delete: met (migration and schema).
- Honeypot returns success, saves nothing, counts toward the limit, logs ids only: met.
- Studio copy failure shows the error; auto-reply failure still shows success: met.
- Email content (subject preview, paragraphs, sign-offs): met (`lib/contact/contact-emails.ts`).
- Success alert with focus, "Back to the studio" and "Open demo inbox": met.
- Errors keep values and the error summary takes focus: met (controlled fields).
- Honeypot hidden from sight and assistive tech: met.
- Links in the guest nav, owner nav, footer and FAQ card, not the admin nav: met.
- Unit, integration and a11y tests: met.
- `docs/data-model.md` notes: not checked (docs are outside this review).

## Working well

- `claimContactSend` takes the locks in a fixed order, with prefixed keys that are separate from sign-in's, and records inside the same transaction. This makes the 5-send limit hold for parallel submits.
- Logging uses ids only, and `ContactForm` keeps values through React's form reset by using controlled fields.
