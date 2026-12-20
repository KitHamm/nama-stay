# Contact form: plan

## Approach

`/contact` is a public Server Component page, like `/faq`, that asks `getSignedInUser()` who is there. A signed-in owner
or admin gets a small client form (`ContactForm`, built like `DogForm`: `useActionState`, controlled values so they
survive a failed submit, `ErrorSummary` or an error `AlertBanner` that takes focus). A signed-out visitor gets an info
`AlertBanner` with a "Sign in" button to `/sign-in?next=%2Fcontact`, which the sign-in page already honours (password
sign-in and "Create demo account" both return there). The studio details aside is a flat `Card` rendered for everyone.

The send is one server action, `sendContactMessage` in `app/actions/contact.ts`, in the order the description fixes:
`requireUser()` (either role), Zod validation, the rate limit, the honeypot, then two mailer sends. The rate limit reuses
the `LoginAttempt` throttle table with a new kind, `CONTACT_SEND`. The table has no demo session column today, so it
gains an optional `demoSessionId` (a cascading relation, set only on contact rows) and `email` becomes optional (contact
rows have none). `claimContactSend` in `lib/auth/login-throttle.ts` takes two advisory locks (the demo session, then the
IP hash, always in that order, like `lockSignInAttempts`), counts both, and records the row in the same transaction, so
parallel submits can't all slip under the limit. It returns `false` when throttled and records nothing then.

Sending goes straight through `mailer.send` (`lib/email/mailer.ts`), not `sendOwnerEmail`: the studio copy is addressed
to the studio and its failure must reach the visitor, and the auto-reply goes to the address the visitor typed, not the
login. The studio copy is sent first and is the send: if it throws, the visitor gets the failure error. The auto-reply
follows, best effort: a failure is logged with ids only and the visitor still sees success. Neither send has a timeout,
because a timed-out studio copy that later commits would make "Nothing was sent" untrue. Because the auto-reply is sent
second it is newest, so it sits at the top of the inbox with the studio copy just below. The email text comes from pure
builders in `lib/contact/contact-emails.ts`, in the shape of `lib/email/booking-emails.ts`.

Links follow the existing pattern: `CONTACT` joins `GUEST_NAV`, `OWNER_NAV` and `FOOTER_STUDIO_LINKS` in
`lib/site/navigation.ts` (not `ADMIN_NAV`), and the FAQ page gains the "Another question?" card, with its copy in
`lib/content/faq.tsx`.

Round 1 of Kit's review (`feedback.md` #3, #4, #8, #9) adds steps 9 to 12. "Send another message" remounts the form
with a new `key`, the only way to reset a `useActionState`, keeping the name and address just used. The expired-session
link returns to `/contact` through `signInReturnPath`, because `/sign-in` with no `next` lands on the role's home page.
The studio details become a schema.org `LocalBusiness` script on `/contact`, built from `STUDIO_DETAILS` so the two
always match. For the header: the owner's eight links plus the name, role switch and Sign out need about 1,270px. The
header row is capped at 1,112px (`max-w-6xl` less its padding), so they never fit on one line at any width, and moving the
actions only below `xl` wouldn't help. So a signed-in visitor's account actions move into the drawer at every width,
and the menu button stays visible for them. The links alone need about 900px, which fits the 984px row at 1024px. A
guest's header is unchanged.

Round 2 (`feedback.md` #10, #11) adds no build step. #10 (a separate message for control characters in the name) is a
change inside step 3's schema that the builder makes from the request itself. #11 keeps step 12 as built: a signed-in
visitor's name, role switch and Sign out stay in the drawer at every width. Recording that under "Differs from the
design" in `description.md` is a change to what Kit agreed, so Kit makes it in `/new-feature`; no build step edits
`description.md`, and the builder ticks #11 once Kit has recorded it.

## Changes at a glance

- Data model: `LoginAttemptKind` gains `CONTACT_SEND`; `LoginAttempt.email` becomes optional; `LoginAttempt` gains an
  optional `demoSessionId` relation to `DemoSession` (`onDelete: Cascade`) and an index on `(demoSessionId, createdAt)`;
  `DemoSession` gains the back-relation `loginAttempts`. Migration `contact_form`. No new model. `docs/data-model.md`
  notes the new kind and the contact messages in the demo inbox.
- Dependencies: none
- Routes, actions and components:
    - new route: `app/contact/page.tsx`
    - new route components: `app/contact/_components/ContactForm.tsx`, `app/contact/_components/StudioDetails.tsx`
    - new action file: `app/actions/contact.ts` (`sendContactMessage`)
    - new lib: `lib/contact/contact-form.ts`, `lib/contact/contact-emails.ts`, `lib/content/contact.ts`
    - changed: `prisma/schema.prisma`, `lib/auth/login-throttle.ts` (`claimContactSend`, `record` generalised),
      `components/ui/Card.tsx` (`as="aside"`), `lib/site/navigation.ts`, `lib/content/faq.tsx`, `app/faq/page.tsx`,
      `docs/data-model.md`
    - changed in round 1: `app/contact/_components/ContactForm.tsx` (send another, expired link), `app/contact/page.tsx`
      and `lib/content/contact.ts` (JSON-LD), `components/SiteHeader.tsx` and `components/MobileMenu.tsx` (account
      actions in the drawer for a signed-in visitor)
- Exceptions to the gate: none. No code is removed, so no test file is deleted. Existing tests that assert the old nav,
  footer and FAQ (no Contact link, no contact card) are updated by the test writer, not deleted: see "Behaviour the
  tests must cover".

## Build order

### 1. Throttle columns and migration

Files: `prisma/schema.prisma` (change), `prisma/migrations/<timestamp>_contact_form/migration.sql` (new, generated),
`docs/data-model.md` (change)

In `prisma/schema.prisma`:

1. In `model DemoSession`, add `loginAttempts LoginAttempt[]` after `demoEmails DemoEmail[]`.
2. Replace the `LoginAttemptKind` enum and the `LoginAttempt` model (with their comments) with:

```prisma
enum LoginAttemptKind {
  FAILED_SIGN_IN
  SWITCH
  // A contact form send that passed validation (contact-form). Counted per demo session and per IP.
  CONTACT_SEND
}

// Throttle records (lib/auth/login-throttle.ts): failed sign-ins, role switches and contact form sends in the last
// 15 minutes. Rows older than that are pruned on each write, so the table stays small without a job.
model LoginAttempt {
  id            String           @id @default(cuid())
  kind          LoginAttemptKind
  // Normalised (trimmed, lower-case) email the attempt was for. Null for a contact send, which is counted by demo
  // session instead.
  email         String?
  ipHash        String
  // The sending demo session, for contact sends only (sign-in attempts happen before there is one). Deleting the demo
  // session deletes its rows, though the prune would remove them within 15 minutes anyway.
  demoSessionId String?
  demoSession   DemoSession?     @relation(fields: [demoSessionId], references: [id], onDelete: Cascade)
  createdAt     DateTime         @default(now())

  @@index([email, createdAt])
  @@index([ipHash, createdAt])
  @@index([demoSessionId, createdAt])
  @@index([createdAt])
}
```

Run `docker compose --env-file .env.local up -d` (if not running), then `npm run migrate -- --name contact_form`. The
generated SQL adds the enum value, drops `NOT NULL` on `email`, adds the column, index and foreign key. Do not edit it.

In `docs/data-model.md`:

- Replace the `LoginAttempt` bullet with:

```markdown
- **`LoginAttempt`** records failed sign-ins, role switches and contact form sends for the throttle. It covers a
  15-minute window and is pruned on each write, so it never needs a job. Sign-in and switch rows carry the email;
  contact rows carry the sending demo session instead (`demoSessionId`, optional, cascade-deleted with the demo).
```

- In `### Demo inbox`, add this bullet after the "Booking and cancelling send their email…" bullet:

```markdown
- The contact form (`app/actions/contact.ts`) sends two messages through the same mailer: the studio copy (from the
  name and address the visitor typed, to the studio) and then an automatic reply back to them. The studio copy is the
  send; the reply is best effort. Sends are limited to 5 per demo session and 5 per IP in 15 minutes
  (`CONTACT_SEND` rows in `LoginAttempt`), which also bounds how fast a burst can push older messages past the cap.
```

Done when: the migration applies, `npx prisma generate` has run, and `npm run checks` passes.

### 2. The contact send throttle

Files: `lib/auth/login-throttle.ts` (change)

1. Add after `MAX_ROLE_SWITCHES`:

```ts
// Contact form sends: per demo session and per IP, same window. Each send can add two inbox messages, so this also
// bounds how many older messages a burst can push past the inbox cap.
export const MAX_CONTACT_SENDS = 5;
```

2. Generalise `record` so a row is owned by an email or a demo session. Replace the two `record` callers and the
   function with:

```ts
export const recordFailedSignIn = (email: string, ipHash: string, db: Db = prisma) =>
	record("FAILED_SIGN_IN", { email }, ipHash, db);
export const recordSwitch = (email: string, ipHash: string) => record("SWITCH", { email }, ipHash, prisma);

// Sign-in and switch rows are counted by email; contact rows by demo session.
type AttemptOwner = { email: string } | { demoSessionId: string };

// Rows older than the window are never read again, so every write prunes them: the table stays small without a job.
// Run in order, so inside a caller's transaction the prune and the insert commit together. Returns the new row's id,
// so a caller can delete its own row later (see authorize).
async function record(kind: LoginAttemptKind, owner: AttemptOwner, ipHash: string, db: Db): Promise<string> {
	await db.loginAttempt.deleteMany({ where: { createdAt: { lt: windowStart() } } });
	const row = await db.loginAttempt.create({ data: { kind, ipHash, ...owner }, select: { id: true } });
	return row.id;
}
```

3. Add, after `isSwitchThrottled`:

```ts
/**
 * Counts one contact form send against the demo session and the IP: true when the send may go ahead (and is now
 * recorded), false when either already has MAX_CONTACT_SENDS in the window (nothing recorded). The check and the record
 * run in one transaction under advisory locks on both (standards §5), so parallel submits count each other. Locked in a
 * fixed order, demo session then IP, so two sends can't deadlock; the key prefixes keep these apart from sign-in's locks.
 */
export async function claimContactSend(demoSessionId: string, ipHash: string): Promise<boolean> {
	return prisma.$transaction(async (tx) => {
		await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`contact-demo:${demoSessionId}`}))`;
		await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`contact-ip:${ipHash}`}))`;
		const since = windowStart();
		const byDemo = await tx.loginAttempt.count({ where: { kind: "CONTACT_SEND", demoSessionId, createdAt: { gt: since } } });
		const byIp = await tx.loginAttempt.count({ where: { kind: "CONTACT_SEND", ipHash, createdAt: { gt: since } } });
		if (byDemo >= MAX_CONTACT_SENDS || byIp >= MAX_CONTACT_SENDS) return false;
		await record("CONTACT_SEND", { demoSessionId }, ipHash, tx);
		return true;
	});
}
```

Leave `lockSignInAttempts`, `isSignInThrottled` and `isSwitchThrottled` unchanged.

Done when: `npm run checks` passes and the existing integration tests for `login-throttle`, `authorize` and
`authorize-switch` still pass (`npm run test:integration:silent`).

### 3. Contact form schema, copy and email builders

Files: `lib/contact/contact-form.ts` (new), `lib/contact/contact-emails.ts` (new)

`lib/contact/contact-form.ts` (pure, client-safe: no Prisma, no `server-only`; `ContactForm` imports from it):

```ts
import { z } from "zod";
import type { ActionFormPayloadResponse } from "@kithamm/action-response";

export const CONTACT_PATH = "/contact";

export const CONTACT_NAME_MAX = 100;
export const CONTACT_EMAIL_MAX = 254;
export const CONTACT_MESSAGE_MIN = 10;
export const CONTACT_MESSAGE_MAX = 2000;
/** The hidden field only a bot fills. Its name is the design's. */
export const HONEYPOT_FIELD = "company_website";

const NAME_REQUIRED = "Enter your name.";
const NAME_TOO_LONG = `Keep your name under ${CONTACT_NAME_MAX} characters.`;
const EMAIL_INVALID = "Enter an email address in the form name@example.com.";
const MESSAGE_TOO_SHORT = `Write a message of at least ${CONTACT_MESSAGE_MIN} characters.`;
const MESSAGE_TOO_LONG = `Keep your message under ${CONTACT_MESSAGE_MAX} characters.`;

export const CONTACT_FORM_INVALID_MESSAGE = "Fix the problems with this form.";
export const CONTACT_RATE_LIMITED_MESSAGE = "You have sent several messages in a short time. Try again in 15 minutes.";
export const CONTACT_SEND_FAILED_MESSAGE = "We could not send your message. Nothing was sent. Try again.";

// Every field is trimmed, so whitespace only counts as empty. Each field's checks abort at the first failure, so the
// form shows one error per field (errForm keeps one message per field). The message's line breaks are normalised to
// \n before it is measured, because browsers submit a textarea's line breaks as \r\n.
export const contactFormSchema = z.object({
	name: z
		.string({ error: NAME_REQUIRED })
		.trim()
		.min(1, { error: NAME_REQUIRED, abort: true })
		.max(CONTACT_NAME_MAX, { error: NAME_TOO_LONG }),
	email: z
		.string({ error: EMAIL_INVALID })
		.trim()
		.min(1, { error: EMAIL_INVALID, abort: true })
		.max(CONTACT_EMAIL_MAX, { error: EMAIL_INVALID, abort: true })
		.email({ error: EMAIL_INVALID }),
	message: z
		.string({ error: MESSAGE_TOO_SHORT })
		.overwrite((text) => text.replace(/\r\n?/g, "\n"))
		.trim()
		.min(CONTACT_MESSAGE_MIN, { error: MESSAGE_TOO_SHORT, abort: true })
		.max(CONTACT_MESSAGE_MAX, { error: MESSAGE_TOO_LONG }),
});

export type ContactFormValues = { name: string; email: string; message: string };

/** What the success alert needs: the name and address as sent (trimmed). */
export type ContactSentPayload = { name: string; email: string };

export type ContactFormResponse = ActionFormPayloadResponse<typeof contactFormSchema.shape, ContactSentPayload>;

export function readContactFormData(formData: FormData) {
	return { name: formData.get("name"), email: formData.get("email"), message: formData.get("message") };
}

/** True when the hidden field holds anything but whitespace: only a bot fills it. */
export function isHoneypotFilled(formData: FormData): boolean {
	const value = formData.get(HONEYPOT_FIELD);
	return typeof value === "string" && value.trim() !== "";
}
```

If `tsc` reports that `.overwrite` does not exist on the installed Zod (4.6.7 has it), stop and log a plan problem;
don't replace it with a `transform` (a transform runs after the checks and would measure `\r\n` as two characters).

`lib/contact/contact-emails.ts` (pure: no database):

```ts
import { STUDIO_SIGN_OFF, type EmailContent } from "@/lib/email/message";

const SUBJECT_PREVIEW_LENGTH = 48;

/** The message as body paragraphs: one per line, blank lines dropped, each trimmed. */
export function messageParagraphs(message: string): string[] {
	return message
		.split(/\r\n|\r|\n/)
		.map((line) => line.trim())
		.filter((line) => line !== "");
}

/**
 * "Contact form: <first 48 characters>", with "…" when the message is longer. Line breaks and runs of spaces become one
 * space, so the subject stays one line. Counted in characters, not UTF-16 units, so an emoji is never cut in half.
 */
export function contactSubject(message: string): string {
	const characters = Array.from(message.replace(/\s+/g, " ").trim());
	const preview = characters.slice(0, SUBJECT_PREVIEW_LENGTH).join("");
	return `Contact form: ${preview}${characters.length > SUBJECT_PREVIEW_LENGTH ? "…" : ""}`;
}

/** The studio copy: what the studio receives. Addressed by the caller. */
export function contactStudioEmail(message: string): EmailContent {
	return {
		subject: contactSubject(message),
		paragraphs: ["New message from the contact form.", ...messageParagraphs(message)],
		signOff: "Sent by the Nama-Stay contact form",
	};
}

/** The automatic reply to the visitor. Addressed by the caller. */
export function contactAutoReplyEmail(name: string, message: string): EmailContent {
	return {
		subject: "We got your message",
		paragraphs: [
			`Hello ${name},`,
			"Thank you for writing to Nama-Stay. This is an automatic reply to say your message arrived.",
			"A real studio would answer within two working days. This one is fictional, so no one will.",
			"Your message:",
			...messageParagraphs(message),
		],
		signOff: STUDIO_SIGN_OFF,
	};
}
```

Done when: `npm run checks` passes.

### 4. The send action

Files: `app/actions/contact.ts` (new)

```ts
"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { err, errForm, okPayload } from "@kithamm/action-response";
import { createLogger } from "@kithamm/logger";
import { getClientIp, hashIp } from "@/lib/auth/client-ip";
import { claimContactSend } from "@/lib/auth/login-throttle";
import { contactAutoReplyEmail, contactStudioEmail } from "@/lib/contact/contact-emails";
import {
	CONTACT_FORM_INVALID_MESSAGE,
	CONTACT_RATE_LIMITED_MESSAGE,
	CONTACT_SEND_FAILED_MESSAGE,
	contactFormSchema,
	isHoneypotFilled,
	readContactFormData,
	type ContactFormResponse,
} from "@/lib/contact/contact-form";
import { isDalError, requireUser } from "@/lib/dal";
import { mailer } from "@/lib/email/mailer";
import { INBOX_PATH, STUDIO_ADDRESS } from "@/lib/email/message";
import { toError } from "@/lib/to-error";

const log = createLogger("contactActions");

// Never log the name, email or message a visitor types (they may be real despite the warnings): ids only.

/**
 * The contact form. In the description's order: signed in (either role), valid fields, the rate limit, the honeypot,
 * then the studio copy and the auto-reply. Only a valid request counts toward the limit; a honeypot hit and a failed
 * send do count, because the row is recorded before either.
 */
export async function sendContactMessage(_prev: ContactFormResponse | undefined, formData: FormData): Promise<ContactFormResponse> {
	const session = await requireUser();
	if (isDalError(session)) return session;
	const { demoSessionId, id: userId } = session.user;

	const parsed = contactFormSchema.safeParse(readContactFormData(formData));
	if (!parsed.success) {
		log.warn("Rejected contact message, invalid fields", { userId });
		return errForm(CONTACT_FORM_INVALID_MESSAGE, parsed.error, "VALIDATION");
	}
	const { name, email, message } = parsed.data;
	const sent = okPayload("Message sent", { name, email });

	let allowed: boolean;
	try {
		allowed = await claimContactSend(demoSessionId, hashIp(getClientIp(await headers())));
	} catch (error) {
		log.error("Failed to check the contact rate limit", { userId, demoSessionId }, toError(error));
		return err(CONTACT_SEND_FAILED_MESSAGE, "SERVER");
	}
	if (!allowed) {
		log.warn("Refused contact message, rate limited", { userId, demoSessionId });
		return err(CONTACT_RATE_LIMITED_MESSAGE, "FORBIDDEN");
	}

	// A bot sees the normal success, so it has no signal to adapt to. Nothing is sent.
	if (isHoneypotFilled(formData)) {
		log.warn("Dropped contact message, honeypot filled", { userId, demoSessionId });
		return sent;
	}

	const visitor = { name, address: email };
	// The studio copy is the send: if it fails, nothing was sent and the visitor is told.
	try {
		await mailer.send({ from: visitor, to: STUDIO_ADDRESS, ...contactStudioEmail(message) }, { demoSessionId });
	} catch (error) {
		log.error("Failed to send a contact message", { userId, demoSessionId }, toError(error));
		return err(CONTACT_SEND_FAILED_MESSAGE, "SERVER");
	}
	// Best effort, as the booking emails: two separate sends, as a real provider needs, so the studio copy stands alone.
	try {
		await mailer.send({ from: STUDIO_ADDRESS, to: visitor, ...contactAutoReplyEmail(name, message) }, { demoSessionId });
	} catch (error) {
		log.error("Failed to send the contact auto-reply", { userId, demoSessionId }, toError(error));
	}

	log.info("Sent a contact message", { userId, demoSessionId });
	revalidatePath(INBOX_PATH);
	return sent;
}
```

`mailer` must be called as `mailer.send(...)` (not destructured), so tests can replace `send`.

Done when: `npm run checks` passes.

### 5. Studio details aside

Files: `lib/content/contact.ts` (new), `components/ui/Card.tsx` (change), `app/contact/_components/StudioDetails.tsx` (new)

`lib/content/contact.ts`:

```ts
import { STUDIO_ADDRESS } from "@/lib/email/message";

// The studio details aside on /contact. Every value is fictional; the email domain is reserved and routes nowhere.
export const STUDIO_DETAILS = {
	addressLines: ["The Old Maltings,", "Harbour Lane", "(fictional)"],
	hoursLines: ["Tuesday to Sunday", "09:00 to 19:00"],
	email: STUDIO_ADDRESS.address,
	phone: "01234 567 890 (not in use)",
	imageDescription: "A low-slung studio door with a bench and two folded blankets outside. Overcast daylight.",
} as const;
```

`components/ui/Card.tsx`: widen `as` to `"div" | "article" | "section" | "aside"` and add to the doc comment:
`` `as="aside"` is for a card that is complementary to the page's main content, labelled with `aria-labelledby`. ``
Nothing else changes.

`app/contact/_components/StudioDetails.tsx` (Server Component, no `"use client"`), exported `StudioDetails()`:

- `<Card as="aside" flat aria-labelledby="studio-details-title">`
- `<h2 id="studio-details-title" className="mb-4 text-xl">Studio details</h2>`
- `<dl className="grid gap-2 text-sm">` with four rows, each `<div className="flex gap-4">`,
  `<dt className="w-24 shrink-0 text-ink-muted">…</dt>` and `<dd className="min-w-0 font-medium">…</dd>` (the
  `/classes` facts pattern):
    - Address: each of `STUDIO_DETAILS.addressLines` as `<span className="block">`
    - Hours: each of `STUDIO_DETAILS.hoursLines` as `<span className="block">`
    - Email: `<a href={`mailto:${STUDIO_DETAILS.email}`}>{STUDIO_DETAILS.email}</a>`
    - Phone: `STUDIO_DETAILS.phone`
- The image placeholder, as the design draws it (there is no photo for it; see Assumptions):
  `<figure role="img" aria-label={`Image placeholder: ${STUDIO_DETAILS.imageDescription}`} className="mt-5 flex aspect-16/10 flex-col justify-end gap-1 overflow-hidden rounded-md border border-border bg-linear-to-br from-brand-soft to-surface-sunken p-4 text-ink">`
  holding `<span className="text-xs font-bold tracking-eyebrow uppercase">Image placeholder</span>` and
  `<span className="max-w-xs text-sm">{STUDIO_DETAILS.imageDescription}</span>`.

Only token classes: no hex, no inline style, no arbitrary values.

Done when: `npm run checks` passes.

### 6. The contact form

Files: `app/contact/_components/ContactForm.tsx` (new)

`"use client"`. Follow `app/dogs/_components/DogForm.tsx` for the error and focus handling.

```ts
type ContactFormProps = { initialEmail: string };
export function ContactForm({ initialEmail }: ContactFormProps)
```

- `const [state, formAction, pending] = useActionState<ContactFormResponse | undefined, FormData>(sendContactMessage, undefined);`
- Controlled values, so they survive React resetting the form after the action:
  `const [values, setValues] = useState<ContactFormValues>({ name: "", email: initialEmail, message: "" });`
  with an `update(key, value)` helper as in `DogForm`.
- `const focusRef = useRef<HTMLDivElement>(null);` and
  `useEffect(() => { if (state) focusRef.current?.focus(); }, [state]);` (every result moves focus: the success alert,
  the error summary or the error alert). Never call `setState` in the effect.
- `fields = state && !state.ok ? state.fields : undefined`; `fieldErrors` in the order name, email, message with ids
  `contact-name`, `contact-email`, `contact-message` (filter out the nulls, as `DogForm`);
  `failure = state && !state.ok && fieldErrors.length === 0 ? state : null`.

Render:

- **Success** (`state?.ok`): instead of the form,
    - `<AlertBanner ref={focusRef} focusable id="contact-sent" tone="success" title="Message sent.">` with
      `<p>{`Thank you, ${state.payload.name}. We will reply to ${state.payload.email}. In this demo nothing is emailed: your message and our automatic reply are in the demo inbox.`}</p>`
    - then `<div className="mt-8 flex flex-wrap gap-3">` with `<ButtonLink href="/" variant="secondary">Back to the studio</ButtonLink>`
      and `<ButtonLink href={INBOX_PATH} variant="quiet">Open demo inbox</ButtonLink>`.
- **Otherwise**:
    - If `fieldErrors.length > 0`: `<div className="mb-6"><ErrorSummary ref={focusRef} errors={fieldErrors} /></div>`.
    - Else if `failure`: `<AlertBanner ref={focusRef} focusable id="contact-form-error" tone="error" title={failure.message} className="mb-6">`
      with, for `failure.code === "EXPIRED"`, `<p><Link href="/sign-in">Create a new demo account</Link></p>`, and for
      `failure.code === "NOT_AUTHORIZED"`, `<p><Link href={signInReturnPath(CONTACT_PATH)}>Sign in</Link></p>`.
      Rate-limit and send-failure errors show the message only.
    - `<form action={formAction} noValidate className="grid gap-5">`:
        - The honeypot first, hidden from sight and assistive tech:
          `<div aria-hidden="true" className="sr-only">` with `<label htmlFor="contact-company-website">Leave this field empty</label>`
          and `<input id="contact-company-website" name={HONEYPOT_FIELD} type="text" tabIndex={-1} autoComplete="off" />`
          (uncontrolled).
        - `<Field id="contact-name" name="name" label="Your name" autoComplete="name" required value={values.name} onChange=… error={fields?.name} />`
        - `<Field id="contact-email" name="email" type="email" label="Email address" hint="We reply to this address. In this demo, replies appear in the demo inbox. Please do not enter real details." autoComplete="email" spellCheck={false} required value={values.email} onChange=… error={fields?.email} />`
        - `<TextArea id="contact-message" name="message" label="Message" hint="At least 10 characters." required value={values.message} onChange=… error={fields?.message} />`
          No `maxLength`: the server's error explains the limit instead of the browser silently cutting text.
        - `<div className="mt-3 flex flex-wrap gap-3"><Button type="submit" pending={pending}>{pending ? "Sending" : "Send message"}</Button></div>`
          (`Button` disables itself and sets `aria-busy` while pending, so the form can't be sent twice).

Imports: `Link` from `next/link`; `useActionState`, `useEffect`, `useRef`, `useState` from `react`; `sendContactMessage`
from `@/app/actions/contact`; `AlertBanner`, `Button`, `ButtonLink`, `ErrorSummary`, `Field`, `TextArea` from
`@/components/ui/*`; `signInReturnPath` from `@/lib/auth/landing`; `CONTACT_PATH`, `HONEYPOT_FIELD` and the types
`ContactFormResponse`, `ContactFormValues` from `@/lib/contact/contact-form`; `INBOX_PATH` from `@/lib/email/message`.

Done when: `npm run checks` passes.

### 7. The Contact page

Files: `app/contact/page.tsx` (new)

```ts
export const metadata = pageMetadata({
	title: "Contact",
	description:
		"Write to the Nama-Stay studio about a class, a nervous dog or a very large one. The studio's address, hours and details.",
	path: CONTACT_PATH,
});

export default async function ContactPage()
```

- `const user = await getSignedInUser();` (from `@/lib/dal`; never redirects).
- `<PageHeader eyebrow="Contact" title="Write to the studio" lead="Questions about a class, a nervous dog or a very large one. We read everything." />`
- `<div className="mx-auto grid w-full max-w-6xl items-start gap-12 px-5 pb-16 md:grid-cols-2">`: one column below
  `md` (form first, then the aside), two equal columns from `md`, as the design's two-up layout.
    - `<div className="min-w-0">`: signed in, `<ContactForm initialEmail={user.email ?? ""} />`; signed out, the prompt:
      `<AlertBanner tone="info" title="Sign in to use the contact form." live={false}>` with
      `<p>In this demo, messages go to your demo inbox, which needs a demo session. Signing in is one click.</p>` and
      `<p className="pt-2"><ButtonLink href={signInReturnPath(CONTACT_PATH)}>Sign in</ButtonLink></p>`.
    - `<StudioDetails />`

Done when: `npm run checks` passes; in `npm run dev`, `/contact` signed out shows the prompt and the aside, its Sign in
button goes to `/sign-in?next=%2Fcontact`, and creating a demo there and choosing continue lands back on `/contact` with
the form and the email prefilled; a valid send shows the success alert and `/inbox` lists "We got your message" above
"Contact form: …", both New.

### 8. Contact links and the FAQ card

Files: `lib/site/navigation.ts` (change), `lib/content/faq.tsx` (change), `app/faq/page.tsx` (change)

`lib/site/navigation.ts`:

- Add `const CONTACT: NavLink = { label: "Contact", href: "/contact" };` after `FAQ`.
- `GUEST_NAV`: `[CLASSES, TIMETABLE, INSTRUCTORS, FAQ, CONTACT]`.
- `OWNER_NAV`: insert `CONTACT` after `FAQ` (before `INBOX`).
- `FOOTER_STUDIO_LINKS`: `[CLASSES, TIMETABLE, INSTRUCTORS, FAQ, CONTACT]`.
- `ADMIN_NAV` and `footerAccountLinks` unchanged.

`lib/content/faq.tsx`:

- Change the comment above `FAQ_ITEMS` to: `// The design's answers that are true today. "Can I cancel a booking?" arrives with class-booking.`
- Add at the end:

```ts
/** The card under the questions, pointing to the contact form. */
export const FAQ_CONTACT_CARD = {
	title: "Another question?",
	body: "Write to us and we will reply in the demo inbox.",
	action: "Contact the studio",
	href: "/contact",
} as const;
```

`app/faq/page.tsx`: inside the `max-w-narrow` column, after the `border-t` wrapper of the questions, add:

```tsx
<Card flat className="mt-12">
	<h2 className="text-xl">{FAQ_CONTACT_CARD.title}</h2>
	<p className="mt-2 mb-4">{FAQ_CONTACT_CARD.body}</p>
	<ButtonLink href={FAQ_CONTACT_CARD.href} variant="secondary">
		{FAQ_CONTACT_CARD.action}
	</ButtonLink>
</Card>
```

importing `Card`, `ButtonLink` and `FAQ_CONTACT_CARD`.

Done when: `npm run checks` passes; Contact shows in the signed-out and owner header and drawer (after FAQ), in the
footer Studio column, and not in the admin nav; the FAQ page ends with the card. The existing unit tests that pin the
old lists (navigation, SiteHeader, SiteFooter, pages FAQ) now fail by design: leave them for the test writer and note it
in `log.md` as `tests needed`.

### 9. Send another message

Files: `app/contact/_components/ContactForm.tsx` (change)

Kit's request `feedback.md` #3. A `useActionState` can't be reset, so the form remounts with a new `key`.

1. Rename the current `ContactForm` function to `ContactFormRound` (not exported) and change its props to:

```ts
type ContactFormRoundProps = {
	initial: ContactFormValues;
	/** True after "Send another message": the message field takes focus, since the name and address are kept. */
	focusMessage: boolean;
	onSendAnother: (sent: ContactSentPayload) => void;
};
```

   Inside it:
    - `useState<ContactFormValues>(initial)` in place of `useState<ContactFormValues>({ name: "", email: initialEmail, message: "" })`.
    - Add `const messageRef = useRef<HTMLTextAreaElement>(null);` and, after the existing focus effect,
      `useEffect(() => { if (focusMessage) messageRef.current?.focus(); }, [focusMessage]);`
    - Pass `ref={messageRef}` to the `TextArea` (React 19 passes `ref` as a prop; `TextArea` spreads it onto the
      `<textarea>`).
    - In the success branch, add as the last child of the `mt-8 flex flex-wrap gap-3` div, after "Open demo inbox":

```tsx
<Button type="button" variant="quiet" onClick={() => onSendAnother(state.payload)}>
	Send another message
</Button>
```

2. Add the exported wrapper above it, keeping the existing `ContactFormProps` and doc comment:

```tsx
export function ContactForm({ initialEmail }: ContactFormProps) {
	// "Send another message" remounts the round with a new key: a fresh action state, the name and address just sent,
	// and an empty message.
	const [round, setRound] = useState({
		key: 0,
		initial: { name: "", email: initialEmail, message: "" } satisfies ContactFormValues,
		focusMessage: false,
	});
	return (
		<ContactFormRound
			key={round.key}
			initial={round.initial}
			focusMessage={round.focusMessage}
			onSendAnother={(sent) =>
				setRound((current) => ({
					key: current.key + 1,
					initial: { name: sent.name, email: sent.email, message: "" },
					focusMessage: true,
				}))
			}
		/>
	);
}
```

3. Add `type ContactSentPayload` to the import from `@/lib/contact/contact-form`.

Done when: `npm run checks` passes; in `npm run dev`, after a successful send, "Send another message" brings the form
back with the name and email kept, the message empty and focused, and no alert; a second send succeeds.

### 10. Expired session returns to the contact page

Files: `app/contact/_components/ContactForm.tsx` (change)

Kit's request `feedback.md` #4. `/sign-in` without `next` lands on the role's home page (`SignInPanel` passes
`safeNextPath(next, "OWNER")` to the credentials screen's continue link, and `SignInForm` uses the same `next`), so the
link must carry it. In the `failure.code === "EXPIRED"` branch, change `<Link href="/sign-in">` to
`<Link href={signInReturnPath(CONTACT_PATH)}>`. The text stays "Create a new demo account". Leave the same link in
`DogForm`, `BookingPanel` and `UpcomingBookings` alone.

Done when: `npm run checks` passes. The ContactForm unit test that expects `href="/sign-in"` on this link now fails by
design: note it in `log.md` as `tests needed`.

### 11. LocalBusiness structured data

Files: `lib/content/contact.ts` (change), `app/contact/page.tsx` (change)

Kit's request `feedback.md` #9 (standards §3: JSON-LD where it applies; Next.js guide `app/guides/json-ld.md`).

`lib/content/contact.ts`:

1. Add `import { SITE_NAME } from "@/lib/site/metadata";`.
2. In `STUDIO_DETAILS`, after `hoursLines`, add:

```ts
	// hoursLines in schema.org's openingHours form, for the structured data.
	openingHours: "Tu-Su 09:00-19:00",
```

3. Add at the end:

```ts
/**
 * schema.org LocalBusiness for /contact, built from the details the aside shows so the two never disagree. The address
 * and phone keep their "(fictional)" and "(not in use)" markings.
 */
export function studioStructuredData() {
	return {
		"@context": "https://schema.org",
		"@type": "LocalBusiness",
		name: SITE_NAME,
		email: STUDIO_DETAILS.email,
		telephone: STUDIO_DETAILS.phone,
		openingHours: STUDIO_DETAILS.openingHours,
		address: { "@type": "PostalAddress", streetAddress: STUDIO_DETAILS.addressLines.join(" ") },
	};
}
```

(`addressLines.join(" ")` is "The Old Maltings, Harbour Lane (fictional)", the description's text.)

`app/contact/page.tsx`: import `studioStructuredData` from `@/lib/content/contact` and render, as the first child of the
fragment (before `PageHeader`):

```tsx
{/* JSON.stringify doesn't escape "<", so a "</script>" in a value could end the tag early (Next.js JSON-LD guide). */}
<script
	type="application/ld+json"
	dangerouslySetInnerHTML={{ __html: JSON.stringify(studioStructuredData()).replace(/</g, "\\u003c") }}
/>
```

Done when: `npm run checks` passes and `/contact` (signed in or out) has exactly one `script[type="application/ld+json"]`
whose JSON equals `studioStructuredData()`.

### 12. Signed-in account actions in the drawer

Files: `components/MobileMenu.tsx` (change), `components/SiteHeader.tsx` (change)

Kit's request `feedback.md` #8 (see Approach for the widths).

`components/MobileMenu.tsx`:

- Props: `type MobileMenuProps = { children: ReactNode; wide?: boolean };` and `export function MobileMenu({ children, wide = false }: MobileMenuProps)`.
- Add to the doc comment: `` With `wide`, the button and drawer stay available above lg too: a signed-in visitor's account actions live only here. ``
- In the matchMedia effect, start with `if (wide) return;` and make the dependency list `[wide]`.
- The menu button's class: `` className={`${ICON_BUTTON_CLASSES} ${wide ? "" : "lg:hidden"}`} ``.

`components/SiteHeader.tsx`: `AccountActions` now renders only in the drawer, so it loses `block`. Replace
`AccountActionsProps`, `AccountActions` and the `SiteHeader` doc comment and return with:

```tsx
type AccountActionsProps = { user: Awaited<ReturnType<typeof getSignedInUser>>; name: string | null };

/** The drawer footer: Sign in, or the name, role switch and Sign out. */
function AccountActions({ user, name }: AccountActionsProps) {
	if (!user) {
		return (
			<ButtonLink href="/sign-in" block>
				Sign in
			</ButtonLink>
		);
	}
	return (
		<>
			<p className="text-sm text-ink-muted">Signed in as {name}</p>
			<SwitchRoleButton currentRole={user.role} block />
			<form action={signOutAction}>
				<Button type="submit" variant="secondary" block>
					Sign out
				</Button>
			</form>
		</>
	);
}

/**
 * The designed topbar: the logo, the role's links from lg, and the drawer. A guest's Sign in sits in the bar from lg. A
 * signed-in visitor's name, role switch and Sign out live in the drawer at every width: the owner's links leave no
 * room for them in the bar.
 */
export async function SiteHeader() {
	// (the four existing const lines, unchanged)
	return (
		<header className={`border-b border-border ${role === "ADMIN" ? "bg-surface-raised" : "bg-surface"}`}>
			<div className="mx-auto flex min-h-18 w-full max-w-6xl items-center gap-6 px-5">
				<Link href="/" className="mr-auto">
					<Image src="/brand/nama-stay-lockup.svg" alt="Nama-Stay, home" width={151} height={32} />
				</Link>
				<NavLinks links={links} label="Main" variant="bar" />
				{user ? null : (
					<div className="hidden items-center gap-2 lg:flex">
						<ButtonLink href="/sign-in" size="sm">
							Sign in
						</ButtonLink>
					</div>
				)}
				{/* Remounts when the visitor changes (sign out, role switch), so an open drawer never shows the old login. */}
				<MobileMenu key={user?.id ?? "signed-out"} wide={user !== null}>
					{/* From lg the bar holds the links, so an open drawer there shows only the account actions. */}
					<div className="lg:hidden">
						<NavLinks links={links} label="Menu" variant="drawer" />
					</div>
					<div className="mt-auto grid gap-3 border-t border-border px-5 py-4 lg:mt-0">
						<AccountActions user={user} name={name} />
					</div>
				</MobileMenu>
			</div>
		</header>
	);
}
```

Nothing else in the header changes: the guest header looks the same at every width.

Done when: `npm run checks` passes. In `npm run dev` as the owner at 1024px and 1280px wide, the bar shows the eight
links on one line with the menu button after them, and the drawer opened there holds "Signed in as …", the role switch
and Sign out. As a guest at 1024px, the bar still shows Sign in and no menu button. These tests now fail by design: the
SiteHeader unit tests that expect the bare name ("Olive Owner", "Ada Admin"), and the desktop branch of the admin test
in `__tests__/a11y/signed-in.spec.ts`, which clicks "Switch to studio admin" without opening the drawer. Note them in
`log.md` as `tests needed`.

## Behaviour the tests must cover

Existing tests to update (not delete), because the description changes what they pin:

- `__tests__/unit/lib/site/navigation.test.ts`: guest, owner and footer Studio lists now include Contact after FAQ; the
  admin nav still doesn't; Inbox is still second to last for the owner.
- `__tests__/unit/components/SiteHeader.test.tsx`: the guest and owner link lists.
- `__tests__/unit/components/SiteFooter.test.tsx`: "never links … Contact" no longer holds; the footer links Contact
  (to `/contact`) in the Studio column, still never Design system, and every `mailto:` is still `.example`.
- `__tests__/unit/app/pages.test.tsx`: the FAQ "no contact card" test becomes: the card shows "Another question?", its
  body and a "Contact the studio" link to `/contact`; there are still seven questions.
- `__tests__/a11y/public-pages.spec.ts` and `__tests__/a11y/signed-in.spec.ts`: `/contact` signed out and signed in,
  including the validation-error state, have no axe violations.

New behaviour:

- **Action, authorization:** signed out returns `NOT_AUTHORIZED` and an expired demo returns `EXPIRED`, before any
  database call and with nothing saved. Owner and admin can both send. The demo session comes from the session, never
  the form (a `demoSessionId` field in the form data is ignored).
- **Validation:** each rule and its message: name empty or whitespace, name of 100 (ok) and 101 (error); email empty,
  malformed, over 254; message under 10 (after trimming), exactly 10 and 2000 (ok), 2001 (error); a message whose
  `\r\n` line breaks would push it over 2000 but whose `\n` count is 2000 is accepted. One error per field. Invalid
  requests save nothing and record no throttle row.
- **Rate limit (integration):** five valid sends in 15 minutes succeed; the sixth returns the rate-limit message and adds
  no inbox row and no throttle row. The same per IP across two demo sessions (5 from demo A and the 6th from demo B on
  the same IP is refused). Rows older than 15 minutes don't count and are pruned on the next write. Parallel sends
  (e.g. 8 at once for one demo) record at most 5 and send at most 5.
- **Honeypot (integration):** a filled `company_website` returns the normal success payload, adds no inbox row, adds one
  throttle row, and its log carries ids only. Whitespace only counts as empty.
- **Sending:** a valid send adds exactly two `DemoEmail` rows in the sender's demo session, both unread: the studio copy
  (from the typed name and email, to `Nama-Stay <hello@nama-stay.example>`, subject "Contact form: " plus the first 48
  characters with "…" only when longer, paragraphs "New message from the contact form." then one per non-blank line,
  sign-off "Sent by the Nama-Stay contact form") and the auto-reply (from the studio, to the typed name and email,
  the description's subject, paragraphs and sign-off, "Your message:" then the same paragraphs), the auto-reply newest.
  Neither appears in another demo's inbox. Values are stored as typed (trimmed), so HTML in them is shown as text.
- **Failures:** a throwing studio-copy send returns "We could not send your message. Nothing was sent. Try again." and
  no auto-reply is sent; a throwing auto-reply still returns success and the studio copy stands; a throwing throttle
  check returns the same failure message. Logs carry ids only, never the name, email or message.
- **Email builders (unit):** `messageParagraphs` (CRLF, CR, blank lines, surrounding spaces), `contactSubject` (47, 48,
  49 characters, line breaks collapsed, an emoji at the boundary not split).
- **Form (unit):** the email is prefilled with the login address and editable; field errors show with an error summary
  that takes focus and values kept; a form-level error (rate limit, send failure) shows in an alert that takes focus with
  values kept; EXPIRED shows the "Create a new demo account" link; while pending the button reads "Sending", is
  disabled and busy; success replaces the form with the alert (focused), "Back to the studio" (to `/`) and "Open demo
  inbox" (to `/inbox`); the honeypot is `aria-hidden`, `tabindex="-1"` and `autocomplete="off"`.
- **Page (unit):** signed out shows the sign-in prompt (its button to `/sign-in?next=%2Fcontact`) and no form; signed in
  shows the form; both show the header copy and the studio details (address, hours, mailto link, phone, placeholder).

Round 1 (steps 9 to 12):

- **Send another message (unit):** the success screen has a "Send another message" button; pressing it brings back the
  form with no alert, the name and email as sent (trimmed), the message empty and focused; a second submit calls the
  action again and can succeed or fail on its own.
- **Expired session (unit):** the EXPIRED alert's "Create a new demo account" link goes to `/sign-in?next=%2Fcontact`
  (update the existing ContactForm test that expects `/sign-in`).
- **Structured data (unit):** `/contact` renders exactly one `application/ld+json` script, signed in and signed out. Its
  parsed JSON is a `LocalBusiness` with the name "Nama-Stay", email `hello@nama-stay.example`, telephone "01234 567 890
  (not in use)", openingHours "Tu-Su 09:00-19:00" and a `PostalAddress` whose streetAddress is "The Old Maltings, Harbour
  Lane (fictional)". The serialised text contains no raw `<`.
- **Header (unit and a11y):** signed in (owner and admin), the bar has no name, role switch or Sign out. The menu button
  has no `lg:hidden`, and the drawer holds "Signed in as <name>", the switch and Sign out. Signed out, the bar still has
  Sign in and the menu button is `lg:hidden`. `MobileMenu` with `wide` doesn't close an open drawer when the window
  grows past lg; without it, the existing behaviour holds. Update the SiteHeader tests that expect the bare name. In
  `__tests__/a11y/signed-in.spec.ts`, the desktop branch of the role switch opens the drawer first, as the phone
  branch does. Desktop axe runs with the drawer open as a signed-in visitor have no violations.

## Out of scope

- Real email, replies from a person or the admin, attachments (description, Out).
- Contact in the admin nav; a character counter; CAPTCHA or third-party spam services; signed-out submissions.
- An unsaved-changes guard on the form (the dog form has one; the description doesn't ask for it here).
- A real photograph in the aside.
- Changing who receives the auto-reply or what it quotes (feedback.md #2). Kit decided no change: Nama-Stay is a demo
  and will never send real email, so the spam-relay concern doesn't apply. The auto-reply still goes to the typed
  address with the message quoted (step 4), and the `real-email-provider` row in `docs/feature-list.md` stays as it is.

## Assumptions

- The aside's image is the design's labelled placeholder, built from tokens, because the description says "the image
  placeholder, as the design" and there is no photo in `public/images/` for it. If Kit wants a real photo instead (as
  public-pages did), that is a plan change: Kit supplies `public/images/contact/<name>.webp` and step 5 uses `next/image`.
- An email over 254 characters shows the same error as a malformed one ("Enter an email address in the form
  name@example.com."): the description lists no separate message.
- The subject's 48 characters are taken after collapsing line breaks and runs of spaces to one space, so the subject is
  one line.
- A failure of the rate-limit check itself (a database error) shows the send-failure message, since nothing was sent.
- `LoginAttempt` grows an optional `demoSessionId` and an optional `email` rather than a new model: the description asks
  for the existing throttle table with a new kind, and the table had no way to count per demo session.
- Neither send has a timeout (unlike `sendOwnerEmail`), because a timed-out studio copy could still commit and the
  failure text would then be untrue.
- "Send another message" keeps the name and email just sent and empties only the message (Kit asked to "reset the
  state"; a visitor writing again is usually the same person). It is a `quiet` button after the two links.
- The expired-session link keeps its text and place in the alert. Only its target changes. The typed message is still
  lost, because a new demo account starts a new session (keeping it would need client storage, which nothing asked for).
- The header widths are estimated from the classes (15px Figtree, `px-3` pills, `sm` buttons), not measured: the spec
  writer can't run the app. If the owner's links still don't fit on one line at 1024px, the next step is a smaller
  bar padding or a shorter label, which would be a plan change.
- The header change applies to every signed-in visitor, admin included, so the header follows one rule. The admin's
  three links would fit with the actions, but sharing the drawer keeps one layout to test.
- The JSON-LD uses the visible strings as they are, markings included (telephone "01234 567 890 (not in use)"), and
  only the fields Kit listed: no `url`, `geo` or locality.
