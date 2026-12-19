# Demo inbox

## Purpose
An email interface with a demo-inbox implementation (feature list: `demo-inbox`). Booking confirmation and
cancellation emails are "sent" through a small mailer interface; the demo implementation saves them, and an in-app
inbox page shows the emails that would have been sent. A real provider later is a one-file swap
(`real-email-provider`, v2). The contact form (`contact-form`) will write to the same inbox.

## Users and access
- One shared inbox per demo session: both its owner and admin logins see every message in it, because it shows
  "what the system would have sent" and one visitor plays both roles. Nothing crosses demo sessions.

## Scope
### In
### Out

## User journeys

## Rules and edge cases
- **Send after commit, best effort:** booking and cancelling commit first, then call the mailer. If sending fails, the
  booking or cancellation still stands, the error is logged (ids only) and the flash shows as normal. This is the
  shape a real provider needs (it can't join a database transaction), so the swap stays one file.

## Data
- A demo email is stored rendered, as a provider would receive it: from, to, subject, plain-text body paragraphs and
  sent time. The inbox shows it as stored (escaped text, no stored HTML), so later class or dog edits never rewrite
  old emails.

## Security and privacy

## UI and content

## Design

## Done when

## Open questions
- Read/unread state ("New" badge) in or out?
- Recipient addresses: the demo logins' generated emails, or a fictional display address?
- The design's confirmation email says "cancel up to 12 hours before"; the real rule is until the session starts.
- Retention and limits on messages per demo.
