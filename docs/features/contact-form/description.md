# Contact form

## Purpose
A Contact page (/contact) with a validated, honeypot- and rate-limited form (feature list: `contact-form`). Nothing is
emailed: a submission is "sent" to the studio through the existing mailer (`lib/email/mailer.ts`), so it lands in the
demo inbox, with an automatic acknowledgement back to the visitor.

## Users and access
- Anyone can open /contact and read the studio details.
- Only a signed-in visitor (owner or admin login) can send the form. Messages land in that demo session's shared inbox.
  A signed-out visitor has no demo session and so no inbox: they see a sign-in prompt in place of the form.
- Nobody can read another demo's contact messages (the inbox already filters by demo).

## Scope
### In
- The /contact page: page header, the form (signed in) or the sign-in prompt (signed out), and the studio details aside.
- The send action: validation, honeypot, rate limit, then two inbox messages (studio copy and auto-reply).
- A new throttle kind for contact sends in the existing throttle table.
- Links: "Contact" in the guest nav and owner nav (after FAQ), in the footer Studio column (after FAQ), and an "Another
  question?" card at the end of the FAQ page, via `lib/site/navigation.ts` and `lib/content/faq.tsx`.
- `docs/data-model.md` notes the new throttle kind and the contact messages in the demo inbox.
### Out
- Real email (the `real-email-provider` v2 swap), replies from a human or from the admin, attachments.
- Contact in the admin nav (admins can still open /contact and send).
- A character counter, CAPTCHA, or any third-party spam service.
- Submissions from signed-out visitors.

## User journeys
Signed-in owner or admin:
1. Opens Contact from the nav, footer or the FAQ card. Sees the form: "Your name" (empty), "Email address" (prefilled
   with their demo login address, editable) and "Message", plus the studio details aside.
2. Submits with mistakes: an error summary at the top takes focus, each field shows its error, values are kept.
3. Submits a valid message: the button shows "Sending" (busy) and the form can't be sent twice; then the success alert
   (takes focus) replaces the form, with "Back to the studio" and "Open demo inbox".
4. Opens the inbox: the auto-reply ("We got your message") and the studio copy ("Contact form: …") are at the top,
   both New.

Signed-out visitor:
1. Opens Contact. In place of the form: an info alert "Sign in to use the contact form." / "In this demo, messages go
   to your demo inbox, which needs a demo session. Signing in is one click." with a "Sign in" button that returns to
   /contact afterwards. The studio details aside shows as normal.

When something goes wrong:
- Validation errors: as step 2, nothing saved, nothing counted.
- Rate limited: form-level error "You have sent several messages in a short time. Try again in 15 minutes.", values
  kept, nothing saved.
- Sending the studio copy fails: form-level error "We could not send your message. Nothing was sent. Try again.",
  values kept.
- Session expired between loading and submitting: the action's normal expired-session response (as other signed-in
  forms do), values kept.
- Bot fills the honeypot: sees the normal success, nothing is saved.

## Rules and edge cases
- **Order of checks:** signed-in check, then validation, then the rate limit, then the honeypot, then send. Only a
  request that passes validation counts toward the limit; the honeypot and failed sends do count.
- **Fields** (all trimmed): name 1 to 100 characters; email a valid address (Zod's email rule), at most 254
  characters; message 10 to 2000 characters, line breaks kept. Honeypot `company_website` must be empty.
- **Rate limit:** at most 5 counted sends per demo session and 5 per IP (hashed, as the sign-in throttle) in 15
  minutes, recorded in the existing throttle table with a new kind. The check and the record run under an advisory
  lock (as `lockSignInAttempts`), so parallel submits can't all slip under the limit. Rows past the window are pruned
  on write, as now.
- **Honeypot:** a filled honeypot returns the normal success, saves nothing, counts toward the limit, and logs only
  that it happened (no field values).
- **Sending:** the studio copy is the send: if the mailer throws, the visitor sees the failure error. The auto-reply is
  sent after it, best effort (as booking emails): if it fails, the studio copy stands, the visitor sees success and
  the error is logged with ids only. This keeps the shape a real provider needs (two separate sends, no shared
  transaction).
- **Double submit:** the button is disabled while sending; the rate limit bounds any replays.
- **Inbox cap:** both messages go through the normal send, so the 100-message cap applies; the rate limit keeps a
  burst from pruning more than 10 messages per 15 minutes.
- Sent times in Europe/London, as the inbox already shows.

## Data
- No new model. Each send adds up to two `DemoEmail` rows in the visitor's demo session (with its `demoSessionId`,
  cascade-deleted with the demo, as now).
- Studio copy: from "<name> <email>" as typed, to "Nama-Stay <hello@nama-stay.example>", subject "Contact form:
  <first 48 characters of the message>" with "…" if longer, body: "New message from the contact form." then the
  message split into paragraphs on blank or new lines, sign-off "Sent by the Nama-Stay contact form".
- Auto-reply: from "Nama-Stay <hello@nama-stay.example>", to "<name> <email>" as typed, content in UI and content.
- One throttle row per counted send (new kind, demo session and hashed IP), pruned after 15 minutes.
- Existing data unchanged.

## Security and privacy
- The action requires a signed-in owner or admin; the demo session comes from the session, never from the form.
- Input validated with Zod at the boundary; stored and shown as plain escaped text (the inbox never renders HTML).
- What the visitor types (name, email, message) may be real personal data despite the warnings: it is stored only in
  their demo's inbox, visible only to that demo's two logins, and deleted with the demo within 24 hours (plus the
  purge). The page hint and the existing demo notice ask visitors not to enter real details.
- Logged: errors and honeypot hits with ids only, never names, emails or message text.
- Rate limited per demo and per hashed IP, as above. No email ever leaves the system.

## UI and content
- Page header: eyebrow "Contact", title "Write to the studio", lead "Questions about a class, a nervous dog or a very
  large one. We read everything."
- Fields: "Your name"; "Email address" with hint "We reply to this address. In this demo, replies appear in the demo
  inbox. Please do not enter real details."; "Message" with hint "At least 10 characters." All required. Button "Send
  message" / "Sending".
- Errors: "Enter your name." / "Keep your name under 100 characters." / "Enter an email address in the form
  name@example.com." / "Write a message of at least 10 characters." / "Keep your message under 2000 characters."
- Success alert: "Message sent." / "Thank you, <name>. We will reply to <email>. In this demo nothing is emailed: your
  message and our automatic reply are in the demo inbox." Buttons "Back to the studio" and "Open demo inbox".
- Auto-reply email: subject "We got your message"; "Hello <name>,"; "Thank you for writing to Nama-Stay. This is an
  automatic reply to say your message arrived."; "A real studio would answer within two working days. This one is
  fictional, so no one will."; "Your message:" then the message paragraphs; sign-off "Nama-Stay (a fictional studio)".
- Aside: Address "The Old Maltings, Harbour Lane (fictional)", Hours "Tuesday to Sunday, 09:00 to 19:00", Email
  hello@nama-stay.example (mailto), Phone "01234 567 890 (not in use)", and the image placeholder, as the design.
- FAQ card: "Another question?" / "Write to us and we will reply in the demo inbox." / "Contact the studio".
- Honeypot is hidden from sight and assistive tech (`aria-hidden`, `tabindex="-1"`, `autocomplete="off"`).
- Built from the existing UI kit (PageHeader, form fields, error summary, AlertBanner, Button).

## Design
Screens: docs/design/nama-stay/01-nama-stay-sit-stay-stretch.html (#/contact with empty, validation errors, submitting
and success states; the FAQ "Another question?" card; Contact in the navs and footer)
Differs from the design:
- Signed-out visitors see a sign-in prompt instead of the form (the design lets them submit and then offers "Sign in
  to see the inbox", which would open a new, empty demo).
- Email is prefilled with the demo login address; its hint adds "Please do not enter real details."
- An automatic reply is sent as well as the studio copy; the success text says both are in the inbox.
- Maximum lengths and their errors, and the rate-limit and send-failure errors, which the design doesn't show.
- Contact is in the owner's main nav (our owner nav already holds Instructors and FAQ) and in the footer Studio
  column, not the Account column.
- The design fakes sending with a timer and sessionStorage; here it is a server action writing real inbox rows.

## Done when
- Signed out, /contact shows the sign-in prompt; signing in from it returns to /contact with the form.
- Kit sends a message as the owner: success alert, then the inbox shows "We got your message" and "Contact form: …",
  both New, with the right name, email and message paragraphs. The admin login sees the same two.
- Empty or too-short fields show the error summary and field errors with values kept.
- The sixth valid send within 15 minutes shows the rate-limit error and adds nothing (integration test, also per IP
  across demos).
- A filled honeypot returns success and adds nothing (integration test).
- A throwing mailer on the studio copy shows the failure error; a throwing auto-reply still shows success (unit or
  integration test).
- Contact links appear in the guest and owner navs, footer and FAQ card, not in the admin nav.
- Unit, integration and a11y tests (including /contact signed out and signed in) pass in the gate.

## Open questions
- None.
