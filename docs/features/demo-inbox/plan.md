# Demo inbox: plan

## Approach

Mail goes through one small interface, `Mailer` (`send(message, scope)`), in `lib/email/`. `lib/email/mailer.ts` is
the single swap point: it exports the implementation in use, today `demoInboxMailer`, which saves the rendered message
as a `DemoEmail` row in the caller's demo session. A real provider later is a new implementation file and a one-line
change in `mailer.ts`. Each send inserts the row and trims that demo's messages to the newest 100 in one transaction,
under a `FOR NO KEY UPDATE` lock on the demo session row, so two sends at once can't both leave 101. That lock mode
doesn't block other inserts that reference the demo session (their foreign-key checks take `KEY SHARE`, which
`NO KEY UPDATE` doesn't conflict with).

The booking actions stay as they are and, only after the booking or cancellation has committed, call
`sendOwnerEmail` (`lib/email/send-owner-email.ts`). It looks up the owner login's name and address, renders nothing
itself, calls the mailer, and catches and logs (ids only) every failure, so a failed send never changes the action's
result or its flash. The email text comes from pure builders in `lib/email/booking-emails.ts`, which reuse the
existing booking copy helpers (`joinNames`, `sessionContext`, `longWhenLabel`) and `lib/dates/london-time.ts`, so the
emails, the flash and My bookings word dates the same way. Cancelling now reads the booking's dog names before it
deletes the booking, because the cancellation email names them.

`/inbox` and `/inbox/[id]` are Server Components that read through a new `lib/dal/inbox.ts`, scoped by
`session.user.demoSessionId` for either role. They are the first pages open to any signed-in role, so the DAL's
`requireUserPage` gains an optional return path and `lib/auth/landing.ts` gains `signInReturnPath` and
`needsAnySignIn`, which the proxy's safety net uses too. Opening a message never writes during render: an unread
message's page renders a tiny client component, `MarkRead`, whose effect calls the `markEmailRead` server action after
the page has loaded. Link prefetching renders pages but never runs effects, so it can't mark mail read. The action
re-checks the id against the caller's demo inside the `updateMany`, is a no-op for an already-read or unknown id, and
revalidates `/inbox` so the badge is gone on return. A failure is logged and the client ignores it.

The pages follow the existing signed-in pages: `PageHeader`, `AlertBanner`, `EmptyState`, `Badge`, `ButtonLink` and
the breadcrumb pattern from `BookPageFrame`, with an `error.tsx` like `app/dogs/error.tsx`. Messages are shown as stored,
as escaped React text only.

## Changes at a glance

- Data model: new `DemoEmail` model (required `demoSessionId`, cascade, index on `(demoSessionId, sentAt)`) and the
  back-relation on `DemoSession`; migration `demo_inbox`. `docs/data-model.md` gains a Demo inbox section.
- Dependencies: none
- Routes, actions and components:
    - new routes: `app/inbox/layout.tsx`, `app/inbox/page.tsx`, `app/inbox/error.tsx`, `app/inbox/[id]/page.tsx`
    - new route components: `app/inbox/_components/MessageList.tsx`, `app/inbox/_components/EmailMessage.tsx`,
      `app/inbox/_components/MarkRead.tsx`
    - new action file: `app/actions/inbox.ts` (`markEmailRead`)
    - changed action file: `app/actions/bookings.ts` (`bookSession` and `cancelBooking` send their email after commit)
    - new lib: `lib/email/message.ts`, `lib/email/demo-inbox-mailer.ts`, `lib/email/mailer.ts`,
      `lib/email/send-owner-email.ts`, `lib/email/booking-emails.ts`, `lib/email/inbox-copy.ts`, `lib/dal/inbox.ts`
    - changed: `prisma/schema.prisma`, `lib/dal/index.ts` (`requireUserPage(path?)`), `lib/auth/landing.ts`,
      `auth.config.ts`, `lib/site/navigation.ts`, `components/ui/icons.tsx` (`MailIcon`), `docs/data-model.md`
- Exceptions to the gate: none. No code is removed, so no test file is deleted.

## Build order

### 1. DemoEmail model and migration

Files: `prisma/schema.prisma` (change), `prisma/migrations/<timestamp>_demo_inbox/migration.sql` (new, generated),
`docs/data-model.md` (change)

In `prisma/schema.prisma`, add `demoEmails DemoEmail[]` to `DemoSession` (after `bookingDogs BookingDog[]`), and add
this model at the end of the file:

```prisma
// One message the system "sent", stored rendered as a provider would receive it, so later class or dog edits never
// rewrite old mail (demo-inbox). One shared inbox per demo session: both its logins see every row. Nothing here is
// HTML: the inbox renders every field as escaped text. At most 100 per demo session: each send trims the oldest
// (lib/email/demo-inbox-mailer.ts).
model DemoEmail {
  id            String      @id @default(cuid())
  demoSessionId String
  demoSession   DemoSession @relation(fields: [demoSessionId], references: [id], onDelete: Cascade)
  fromName      String
  fromAddress   String
  toName        String
  toAddress     String
  subject       String
  // Plain-text body paragraphs, the greeting first. The sign-off is kept apart so the inbox can style it.
  paragraphs    String[]
  signOff       String
  // The send time is the creation time, so there is no separate createdAt.
  sentAt        DateTime    @default(now())
  // Null while unread. Shared by the owner and admin logins.
  readAt        DateTime?
  updatedAt     DateTime    @updatedAt

  // The inbox list (newest first) and the cap's trim. Its leading column also serves as the demoSessionId index.
  @@index([demoSessionId, sentAt])
}
```

Run `docker compose --env-file .env.local up -d` (if not running), then `npm run migrate -- --name demo_inbox`.

In `docs/data-model.md`, add this section after `### Bookings` (before the "Expiry:" paragraph):

```markdown
### Demo inbox

- **`DemoEmail`**: one message the system would have sent, stored rendered: from and to (name and address), subject,
  plain-text body paragraphs, sign-off, `sentAt` and `readAt` (null while unread). It belongs to a demo session, and
  both of its logins see the same inbox and the same read state.
- Mail is sent through the `Mailer` interface (`lib/email/mailer.ts`); the demo implementation saves the row. Each send
  inserts the message and deletes that demo's messages beyond the newest 100, in one transaction.
- Booking and cancelling send their email after their own write has committed, best effort: a failed send is logged
  and the booking or cancellation stands.
- Reads and the mark-read write go through `lib/dal/inbox.ts` and `app/actions/inbox.ts`, filtered by `demoSessionId`.
  Existing demos start with an empty inbox; nothing is backfilled.
```

Done when: the migration applies, `npx prisma generate` has run, and `npm run checks` passes.

### 2. The mailer and the demo inbox implementation

Files: `lib/email/message.ts` (new), `lib/email/demo-inbox-mailer.ts` (new), `lib/email/mailer.ts` (new)

`lib/email/message.ts` (pure: no Prisma, no `server-only`, so client-safe code may import its types):

```ts
// The mailer's message shape: what any provider receives. Plain text only, never HTML.
export type EmailAddress = { name: string; address: string };

/** The rendered parts of a message, before it is addressed. */
export type EmailContent = { subject: string; paragraphs: string[]; signOff: string };

export type OutgoingEmail = EmailContent & { from: EmailAddress; to: EmailAddress };

/**
 * Sends one message. `scope` is the demo session the send belongs to: the demo inbox stores the message there, and a
 * real provider (real-email-provider, v2) can ignore it. Throws when the message can't be sent.
 */
export type Mailer = { send(message: OutgoingEmail, scope: { demoSessionId: string }): Promise<void> };

/** The studio's address: the sender of every booking email, and the recipient of contact form messages (contact-form). */
// Both demo domains (.example here, .demo for the logins) are reserved and route nowhere.
export const STUDIO_ADDRESS: EmailAddress = { name: "Nama-Stay", address: "hello@nama-stay.example" };

export const STUDIO_SIGN_OFF = "Nama-Stay (a fictional studio)";

/** Messages kept per demo session. Each send deletes any beyond the newest this many. */
export const DEMO_INBOX_CAP = 100;

export const INBOX_PATH = "/inbox";
```

`lib/email/demo-inbox-mailer.ts`:

```ts
import "server-only";
import type { Mailer } from "@/lib/email/message";
import { DEMO_INBOX_CAP } from "@/lib/email/message";
import { prisma } from "@/lib/prisma";

// The demo's mailer: nothing leaves the server. The message is saved to the demo session's inbox instead.
export const demoInboxMailer: Mailer = {
	async send(message, { demoSessionId }) {
		await prisma.$transaction(async (tx) => {
			// One send per demo session at a time, so two at once can't both keep 101. NO KEY UPDATE rather than UPDATE:
			// inserts elsewhere that reference this demo session take KEY SHARE for their foreign key, which it doesn't block.
			await tx.$queryRaw`SELECT 1 FROM "DemoSession" WHERE id = ${demoSessionId} FOR NO KEY UPDATE`;
			await tx.demoEmail.create({
				data: {
					demoSessionId,
					fromName: message.from.name,
					fromAddress: message.from.address,
					toName: message.to.name,
					toAddress: message.to.address,
					subject: message.subject,
					paragraphs: message.paragraphs,
					signOff: message.signOff,
				},
				select: { id: true },
			});
			const overflow = await tx.demoEmail.findMany({
				where: { demoSessionId },
				orderBy: [{ sentAt: "desc" }, { id: "desc" }],
				skip: DEMO_INBOX_CAP,
				select: { id: true },
			});
			if (overflow.length > 0) await tx.demoEmail.deleteMany({ where: { id: { in: overflow.map((row) => row.id) } } });
		});
	},
};
```

If the `create` for a demo session id that doesn't exist fails, that is a foreign-key error and the transaction throws:
leave it, the caller handles every failure.

`lib/email/mailer.ts`:

```ts
import "server-only";
import { demoInboxMailer } from "@/lib/email/demo-inbox-mailer";
import type { Mailer } from "@/lib/email/message";

// The one place that picks the implementation. A real provider (real-email-provider, v2) is a new Mailer in its own
// file and this line. Kept as an object so tests can replace send.
export const mailer: Mailer = demoInboxMailer;
```

Done when: `npm run checks` passes.

### 3. Booking email copy and the best-effort send

Files: `lib/email/booking-emails.ts` (new), `lib/email/send-owner-email.ts` (new)

`lib/email/booking-emails.ts` (pure):

```ts
import { joinNames, longWhenLabel, sessionContext } from "@/lib/bookings/booking-copy";
import { formatLondonTime, londonDateOf } from "@/lib/dates/london-time";
import { STUDIO_SIGN_OFF, type EmailContent } from "@/lib/email/message";
import { longDateLabel } from "@/lib/studio/timetable";

export type BookingConfirmationInput = {
	dogNames: readonly string[];
	className: string;
	/** The Doga flag: the owner joins in. */
	ownerAttends: boolean;
	instructorName: string;
	startsAt: Date;
	endsAt: Date;
	/** Absolute URL of My bookings, e.g. "https://nama-stay.kitmakesthings.com/account". */
	accountUrl: string;
};

export function bookingConfirmationEmail(input: BookingConfirmationInput): EmailContent
export function bookingCancellationEmail(input: { dogNames: readonly string[]; className: string; startsAt: Date }): EmailContent
```

Confirmation, exactly:

- subject: `` `Booking confirmed: ${sessionContext(className, startsAt)}` `` ("Booking confirmed: Doga, Sun 20 Dec at 10:00")
- paragraphs, in order:
    1. `"Hello,"`
    2. `` `${joinNames(dogNames)} ${dogNames.length > 1 ? "are" : "is"} booked into ${className} with ${instructorName} on ${longWhenLabel(startsAt, endsAt)}.` ``
       ("Biscuit is booked into Doga with Imogen Aldous on Sunday 20 December, 10:00 to 11:00.")
    3. `ownerAttends ? "This is a Doga class. You join in. Bring a mat or borrow one of ours." : "You can wait beside the mat. No treats during the poses."`
    4. `` `You can cancel from My bookings until the session starts: ${accountUrl}` ``
    5. `"See you on the mat."`
- signOff: `STUDIO_SIGN_OFF`

Cancellation, exactly:

- subject: `` `Booking cancelled: ${sessionContext(className, startsAt)}` ``
- paragraphs, in order:
    1. `"Hello,"`
    2. `` `Your booking for ${joinNames(dogNames)} in ${className} on ${longDateLabel(londonDateOf(startsAt))} at ${formatLondonTime(startsAt)} has been cancelled.` ``
    3. `"The places are available to other owners again."`
    4. `"You are welcome to book another session at any time."`
- signOff: `STUDIO_SIGN_OFF`

`lib/email/send-owner-email.ts`:

```ts
import "server-only";
import { createLogger } from "@kithamm/logger";
import { mailer } from "@/lib/email/mailer";
import { STUDIO_ADDRESS, type EmailContent } from "@/lib/email/message";
import { prisma } from "@/lib/prisma";
import { toError } from "@/lib/to-error";

// Ids only: never subjects, bodies, addresses or dog names.
const log = createLogger("ownerEmail");

/**
 * Sends `content` from the studio to the demo session's owner login, as its name and address stand. Best effort: call
 * it only after the action's own write has committed (a provider can't join a database transaction). It never throws:
 * a failure is logged and the caller carries on as if it had been sent. `context` is ids only.
 */
export async function sendOwnerEmail(
	scope: { demoSessionId: string; ownerUserId: string },
	content: EmailContent,
	context: Record<string, string>,
): Promise<void> {
	try {
		const owner = await prisma.user.findFirst({
			where: { id: scope.ownerUserId, demoSessionId: scope.demoSessionId },
			select: { name: true, email: true },
		});
		if (!owner) {
			log.warn("Skipped an email, owner login not found", { userId: scope.ownerUserId, ...context });
			return;
		}
		await mailer.send(
			{ from: STUDIO_ADDRESS, to: { name: owner.name, address: owner.email }, ...content },
			{ demoSessionId: scope.demoSessionId },
		);
		log.info("Sent an email", { userId: scope.ownerUserId, ...context });
	} catch (error) {
		log.error("Failed to send an email", { userId: scope.ownerUserId, ...context }, toError(error));
	}
}
```

Done when: `npm run checks` passes.

### 4. Send the booking and cancellation emails

Files: `app/actions/bookings.ts` (change)

Imports to add: `bookingCancellationEmail`, `bookingConfirmationEmail` from `@/lib/email/booking-emails`;
`sendOwnerEmail` from `@/lib/email/send-owner-email`; `siteUrl` from `@/lib/site/site-url`.

`bookSession`:

- Widen the `booked` member of `BookOutcome` to
  `{ kind: "booked"; dogNames: string[]; className: string; ownerAttends: boolean; instructorName: string; startsAt: Date; endsAt: Date }`.
- In the transaction's `classSession` read, change the select to
  `{ startsAt: true, endsAt: true, capacity: true, classType: { select: { name: true, ownerAttends: true } }, instructor: { select: { name: true } } }`,
  and return the new fields in the `booked` outcome (`ownerAttends: classSession.classType.ownerAttends`,
  `instructorName: classSession.instructor.name`, `endsAt: classSession.endsAt`).
- After `log.info("Booked a session", ...)` and before `return flashAndRedirect(...)`, add:

```ts
	// After the commit, best effort: a failed send is logged inside and the booking stands.
	await sendOwnerEmail(
		{ demoSessionId, ownerUserId },
		bookingConfirmationEmail({
			dogNames: outcome.dogNames,
			className: outcome.className,
			ownerAttends: outcome.ownerAttends,
			instructorName: outcome.instructorName,
			startsAt: outcome.startsAt,
			endsAt: outcome.endsAt,
			accountUrl: new URL(ACCOUNT_PATH, siteUrl()).href,
		}),
		{ sessionId },
	);
```

`cancelBooking`:

- Change `CancelOutcome`'s `cancelled` member to `{ kind: "cancelled"; className: string; startsAt: Date; dogNames: string[] }`.
- In the `prisma.booking.findFirst` select, add the dogs before the delete removes them:
  `dogs: { orderBy: [{ dog: { createdAt: "asc" } }, { dog: { id: "asc" } }], select: { dog: { select: { name: true } } } }`
  (not filtered by `removedAt`: the email names every dog on the booking).
- In the `cancelled` outcome add `dogNames: booking.dogs.map((row) => row.dog.name)`.
- After `log.info("Cancelled a booking", ...)` and before its `return flashAndRedirect(...)`, add:

```ts
	await sendOwnerEmail(
		{ demoSessionId, ownerUserId },
		bookingCancellationEmail({ dogNames: outcome.dogNames, className: outcome.className, startsAt: outcome.startsAt }),
		{ bookingId },
	);
```

Nothing else in the file changes: refusals, the already-cancelled and started paths send nothing, and the flash
copy (which already says "A confirmation is in the demo inbox.") stays.

Done when: `npm run checks` passes; booking a session in the dev app adds one `DemoEmail` row for the demo, and
cancelling it adds a second.

### 5. Sign-in for any role, the inbox DAL and copy helpers

Files: `lib/auth/landing.ts` (change), `auth.config.ts` (change), `lib/dal/index.ts` (change),
`lib/email/inbox-copy.ts` (new), `lib/dal/inbox.ts` (new)

`lib/auth/landing.ts`, add after `signInPath`:

```ts
/** Pages any signed-in visitor may open, whatever the role (the demo inbox). */
export function needsAnySignIn(pathname: string): boolean {
	return /^\/inbox(\/|$)/.test(pathname);
}

/** Where a page any role may open sends a signed-out visitor: sign-in, then back to `next`. No role notice. */
export function signInReturnPath(next: string): string {
	return `/sign-in?${new URLSearchParams({ next })}`;
}
```

`requiredRole` is unchanged, so `safeNextPath` keeps `/inbox` for both roles.

`auth.config.ts`, the `authorized` callback becomes:

```ts
		authorized({ auth, request }) {
			const { pathname, search } = request.nextUrl;
			const role = requiredRole(pathname);
			if (!role && !needsAnySignIn(pathname)) return true;
			if (auth?.demoExpired) return Response.redirect(new URL("/sign-in?expired=1", request.url));
			if (auth?.user) return true;
			const next = `${pathname}${search}`;
			return Response.redirect(new URL(role ? signInPath(role, next) : signInReturnPath(next), request.url));
		},
```

(import `needsAnySignIn` and `signInReturnPath` alongside the existing imports; keep the existing comment.)

`lib/dal/index.ts`: import `signInReturnPath` from `@/lib/auth/landing` (beside `signInPath`) and change
`requireUserPage` to take an optional return path. With no argument it behaves exactly as now:

```ts
/** For pages any role may open: redirects to sign-in, with a way back to `path` when given, instead of returning an error. */
export async function requireUserPage(path?: string) {
	const session = await requireUser();
	if (!isDalError(session)) return session;
	if (session.code === "EXPIRED") redirect(EXPIRED_SIGN_IN);
	redirect(path ? signInReturnPath(path) : "/sign-in");
}
```

`lib/email/inbox-copy.ts` (pure):

```ts
import { formatLondonTime, londonDateOf } from "@/lib/dates/london-time";
import type { EmailAddress } from "@/lib/email/message";
import { dayMonthLabel } from "@/lib/studio/timetable";

/** "Demo dog owner <owner.ab12@nama-stay.demo>" */
export function formatAddress(address: EmailAddress): string {
	return `${address.name} <${address.address}>`;
}

/** The list's one-line preview: "To <name>. <first body line after the greeting>" (the only line when there is one). */
export function inboxPreview(toName: string, paragraphs: readonly string[]): string {
	const line = paragraphs[1] ?? paragraphs[0] ?? "";
	return `To ${toName}. ${line}`;
}

/** "19 Dec, 14:05", London time: the list's and the message's sent date. */
export function sentLabel(sentAt: Date): string {
	return `${dayMonthLabel(londonDateOf(sentAt))}, ${formatLondonTime(sentAt)}`;
}
```

`lib/dal/inbox.ts`:

```ts
import "server-only";
import { cache } from "react";
import { isDalError, requireUser } from "@/lib/dal";
import { isRecordId } from "@/lib/bookings/booking-rules";
import { formatAddress, inboxPreview } from "@/lib/email/inbox-copy";
import { DEMO_INBOX_CAP } from "@/lib/email/message";
import { prisma } from "@/lib/prisma";

// The demo session's shared inbox: either login, scoped by the session and never by input. Pages gate with
// requireUserPage first, so a missing session here is a bug: fail closed by throwing, as lib/dal/dogs.ts does.
async function inboxDemoSessionId(): Promise<string> {
	const session = await requireUser();
	if (isDalError(session)) throw new Error("Inbox reads need a signed-in owner or admin");
	return session.user.demoSessionId;
}

export type InboxListItem = { id: string; subject: string; sentAt: Date; unread: boolean; preview: string };

/** The demo's messages, newest first. The cap keeps the list short, so there is no paging. */
export async function listInboxEmails(): Promise<InboxListItem[]> {
	const demoSessionId = await inboxDemoSessionId();
	const rows = await prisma.demoEmail.findMany({
		where: { demoSessionId },
		orderBy: [{ sentAt: "desc" }, { id: "desc" }],
		take: DEMO_INBOX_CAP,
		select: { id: true, subject: true, toName: true, paragraphs: true, sentAt: true, readAt: true },
	});
	return rows.map((row) => ({
		id: row.id,
		subject: row.subject,
		sentAt: row.sentAt,
		unread: row.readAt === null,
		preview: inboxPreview(row.toName, row.paragraphs),
	}));
}

export type InboxEmail = {
	id: string;
	subject: string;
	from: string;
	to: string;
	sentAt: Date;
	paragraphs: string[];
	signOff: string;
	unread: boolean;
};

/** One message in the demo's inbox, or null. Another demo's id looks the same as a made-up one. Cached per request so
 * generateMetadata and the page share one read. */
export const findInboxEmail = cache(async (id: string): Promise<InboxEmail | null> => {
	const demoSessionId = await inboxDemoSessionId();
	if (!isRecordId(id)) return null;
	const row = await prisma.demoEmail.findFirst({
		where: { id, demoSessionId },
		select: {
			id: true,
			subject: true,
			fromName: true,
			fromAddress: true,
			toName: true,
			toAddress: true,
			sentAt: true,
			paragraphs: true,
			signOff: true,
			readAt: true,
		},
	});
	if (!row) return null;
	return {
		id: row.id,
		subject: row.subject,
		from: formatAddress({ name: row.fromName, address: row.fromAddress }),
		to: formatAddress({ name: row.toName, address: row.toAddress }),
		sentAt: row.sentAt,
		paragraphs: row.paragraphs,
		signOff: row.signOff,
		unread: row.readAt === null,
	};
});
```

Done when: `npm run checks` passes, and signed out, opening `/inbox/x` in the dev app goes to
`/sign-in?next=%2Finbox%2Fx` with no role notice.

### 6. The mark-read action

Files: `app/actions/inbox.ts` (new)

```ts
"use server";

import { revalidatePath } from "next/cache";
import { err, ok, type ActionResponse } from "@kithamm/action-response";
import { createLogger } from "@kithamm/logger";
import { isRecordId } from "@/lib/bookings/booking-rules";
import { isDalError, requireUser } from "@/lib/dal";
import { INBOX_PATH } from "@/lib/email/message";
import { prisma } from "@/lib/prisma";
import { toError } from "@/lib/to-error";

const log = createLogger("inboxActions");

/**
 * Marks one of the demo's messages read. Called from the message page's effect after it loads, never during render,
 * so a prefetch can't mark mail read. Already read, made up or another demo's: a no-op with the same answer, so ids
 * can't be probed. The client ignores the result: a failure leaves the message New until it is opened again.
 */
export async function markEmailRead(emailId: string): Promise<ActionResponse> {
	const session = await requireUser();
	if (isDalError(session)) return session;
	const { demoSessionId, id: userId } = session.user;
	if (!isRecordId(emailId)) {
		log.warn("Refused mark read, not an email id", { userId });
		return ok("Nothing to mark");
	}
	let count: number;
	try {
		// The demo scope and "still unread" are in the write itself.
		({ count } = await prisma.demoEmail.updateMany({
			where: { id: emailId, demoSessionId, readAt: null },
			data: { readAt: new Date() },
		}));
	} catch (error) {
		log.error("Failed to mark an email read", { userId, emailId }, toError(error));
		return err("Something went wrong. Try again.", "SERVER");
	}
	if (count === 0) {
		log.info("Mark read was a no-op", { userId, emailId });
		return ok("Nothing to mark");
	}
	log.info("Marked an email read", { userId, emailId });
	revalidatePath(INBOX_PATH);
	return ok("Marked read");
}
```

Done when: `npm run checks` passes.

### 7. Mail icon

Files: `components/ui/icons.tsx` (change)

Add after `PawIcon`, using the file's `LineIcon`:

```tsx
export function MailIcon({ className }: { className?: string }) {
	return (
		<LineIcon className={className}>
			<rect x="3.5" y="5.5" width="17" height="13" rx="2.5" />
			<path d="M4 7.5l8 6 8-6" />
		</LineIcon>
	);
}
```

Done when: `npm run checks` passes.

### 8. Inbox page

Files: `app/inbox/layout.tsx` (new), `app/inbox/page.tsx` (new), `app/inbox/error.tsx` (new),
`app/inbox/_components/MessageList.tsx` (new)

`app/inbox/layout.tsx`:

```tsx
import { requireUserPage } from "@/lib/dal";
import { INBOX_PATH } from "@/lib/email/message";

// Belt and braces: every page checks too, so the layout can't be the only gate. Either role may open the inbox.
export default async function InboxLayout({ children }: LayoutProps<"/inbox">) {
	await requireUserPage(INBOX_PATH);
	return children;
}
```

`app/inbox/_components/MessageList.tsx` (Server Component, no `"use client"`). Props:
`{ emails: InboxListItem[] }` (`import type { InboxListItem } from "@/lib/dal/inbox"`). Markup and classes:

- `<ul aria-label="Messages" className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface-raised">`
- each `<li key={email.id}>` holds one `next/link` `<Link href={`/inbox/${email.id}`}>` with
  `className="block min-h-18 px-5 py-4 text-ink no-underline hover:bg-brand-soft hover:text-ink focus-visible:-outline-offset-3"`
  (the negative offset keeps the focus ring inside the list's clipped corners), containing:
    - `<span className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">`
        - `<span className="flex flex-wrap items-center gap-2">` holding `<span className="font-semibold">{email.subject}</span>`
          and, only when `email.unread`, `<Badge tone="info">New</Badge>` (import `Badge` from `@/components/ui/Badge`)
        - `<time dateTime={email.sentAt.toISOString()} className="shrink-0 text-sm text-ink-muted">{sentLabel(email.sentAt)}</time>`
    - `<span className="mt-1 block truncate text-sm text-ink-muted">{email.preview}</span>`

"New" is a text badge, so it isn't colour alone. All text is plain JSX text (escaped).

`app/inbox/page.tsx`:

```tsx
import type { Metadata } from "next";
import { MessageList } from "@/app/inbox/_components/MessageList";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { EmptyState } from "@/components/ui/EmptyState";
import { MailIcon } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/PageHeader";
import { requireUserPage } from "@/lib/dal";
import { listInboxEmails } from "@/lib/dal/inbox";
import { INBOX_PATH } from "@/lib/email/message";
import { TIMETABLE_PATH } from "@/lib/studio/timetable";

export const metadata: Metadata = { title: "Demo inbox" };

export default async function InboxPage() {
	await requireUserPage(INBOX_PATH);
	const emails = await listInboxEmails();
	return (
		<>
			<PageHeader eyebrow="Demo inbox" title="Inbox" />
			<div className="mx-auto w-full max-w-6xl px-5 pb-16">
				<div className="grid max-w-narrow gap-6">
					<AlertBanner tone="info" title="Nothing here was really emailed." live={false}>
						<p>This inbox shows the messages the real system would have sent.</p>
					</AlertBanner>
					{emails.length === 0 ? (
						<EmptyState
							icon={<MailIcon className="size-14 text-brand" />}
							title="No messages yet"
							action={
								<ButtonLink href={TIMETABLE_PATH} variant="secondary">
									View timetable
								</ButtonLink>
							}
						>
							Booking confirmations, cancellations and contact form messages will appear here.
						</EmptyState>
					) : (
						<MessageList emails={emails} />
					)}
				</div>
			</div>
		</>
	);
}
```

The column is `max-w-narrow` (46rem, the existing reading-column token) left-aligned under the page header; the
design's 52rem is merged into it rather than adding a near-duplicate token. It is the same at every width: at 375px the
row wraps the date under the subject (`flex-wrap`), and the preview truncates.

`app/inbox/error.tsx`: copy `app/dogs/error.tsx`'s shape (`"use client"`, the `retry` prop, nothing logged here) with
`<PageHeader eyebrow="Demo inbox" title="Inbox" />`, then in `mx-auto w-full max-w-6xl px-5 pb-16` an
`<AlertBanner tone="error" title="We could not load the inbox.">` holding only
`<div className="pt-1.5"><Button variant="secondary" size="sm" onClick={() => retry()}>Try again</Button></div>`.
It also covers the message page.

Done when: `npm run checks` passes; in the dev app `/inbox` shows the info alert and the empty state for a fresh demo,
and the list (newest first, "New" on unread rows) after a booking.

### 9. Message page

Files: `app/inbox/_components/MarkRead.tsx` (new), `app/inbox/_components/EmailMessage.tsx` (new),
`app/inbox/[id]/page.tsx` (new)

`app/inbox/_components/MarkRead.tsx`:

```tsx
"use client";

import { useEffect } from "react";
import { markEmailRead } from "@/app/actions/inbox";

/** Marks the message read once the page has loaded: an explicit write after render, so link prefetching never does it. */
export function MarkRead({ emailId }: { emailId: string }) {
	useEffect(() => {
		// Nothing is shown either way: a failure leaves the message New, and it is marked the next time it is opened.
		markEmailRead(emailId).catch(() => undefined);
	}, [emailId]);
	return null;
}
```

`app/inbox/_components/EmailMessage.tsx` (Server Component). Props: `{ email: InboxEmail }`
(`import type { InboxEmail } from "@/lib/dal/inbox"`). Markup:

- `<article aria-labelledby="message-subject" className="overflow-hidden rounded-md border border-border bg-surface-raised shadow-soft">`
- head: `<div className="grid gap-2 border-b border-border bg-surface-sunken px-6 py-5">`
    - `<h1 id="message-subject" tabIndex={-1} className="font-sans text-lg font-semibold break-words">{email.subject}</h1>`
      (`font-sans` overrides the display font that base styles give `h1`, as the design does)
    - `<dl className="grid gap-1 text-sm">` with three rows, each `<div className="flex flex-wrap gap-x-2">`
      `<dt className="text-ink-muted">From</dt><dd className="min-w-0 break-words">{email.from}</dd></div>`; then To
      (`email.to`) and Date (`<dd><time dateTime={email.sentAt.toISOString()}>{sentLabel(email.sentAt)}</time></dd>`)
- body: `<div className="grid max-w-xl gap-4 px-6 py-6 break-words">` with one `<p key={index}>{paragraph}</p>` per
  `email.paragraphs` entry (index keys are fine: the list never reorders), then
  `<p className="text-ink-muted">{email.signOff}</p>`. `break-words` keeps the My bookings URL from overflowing at 375px.
  The URL stays plain text: the message is shown as stored.

`app/inbox/[id]/page.tsx`:

```tsx
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EmailMessage } from "@/app/inbox/_components/EmailMessage";
import { MarkRead } from "@/app/inbox/_components/MarkRead";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { BackIcon } from "@/components/ui/icons";
import { requireUserPage } from "@/lib/dal";
import { findInboxEmail } from "@/lib/dal/inbox";
import { INBOX_PATH } from "@/lib/email/message";

export async function generateMetadata({ params }: PageProps<"/inbox/[id]">): Promise<Metadata> {
	const { id } = await params;
	await requireUserPage(`${INBOX_PATH}/${id}`);
	const email = await findInboxEmail(id);
	// The subject is the page's title, so the route announcer reads it on navigation.
	return { title: email ? email.subject : "Demo inbox" };
}

export default async function InboxMessagePage({ params }: PageProps<"/inbox/[id]">) {
	const { id } = await params;
	await requireUserPage(`${INBOX_PATH}/${id}`);
	// Another demo's message, a made-up id and one trimmed by the cap all look the same: a 404.
	const email = await findInboxEmail(id);
	if (!email) notFound();
	return (
		<div className="mx-auto w-full max-w-narrow px-5 pt-10 pb-16">
			<nav aria-label="Breadcrumb" className="mb-4 text-sm">
				<Link href={INBOX_PATH} className="inline-flex min-h-11 items-center gap-1.5">
					<BackIcon className="size-4" />
					Back to inbox
				</Link>
			</nav>
			<div className="grid gap-5">
				<AlertBanner tone="info" title="Demo only. This was not sent." live={false} />
				<EmailMessage email={email} />
			</div>
			{email.unread ? <MarkRead emailId={email.id} /> : null}
		</div>
	);
}
```

Don't encode `id` yourself: it is only compared in the DAL and passed to `signInReturnPath`, which URL-encodes the
whole path through `URLSearchParams`. `MessageList` and `EmailMessage` import `sentLabel` from
`@/lib/email/inbox-copy`; `app/inbox/error.tsx` imports `AlertBanner`, `Button` and `PageHeader` from `@/components/ui/`.

Done when: `npm run checks` passes; in the dev app opening a New message shows the full email, and going back to
`/inbox` shows it without the badge; `/inbox/not-a-real-id` is the 404 page.

### 10. Inbox links in the owner and admin navs

Files: `lib/site/navigation.ts` (change)

Add `const INBOX: NavLink = { label: "Inbox", href: "/inbox" };` beside the other constants (it is
`INBOX_PATH`'s value; keep the literal like the other links rather than importing). Then:

- `OWNER_NAV`: `[CLASSES, TIMETABLE, { label: "My dogs", href: "/dogs" }, INSTRUCTORS, FAQ, INBOX, { label: "My account", href: "/account" }]`
- `ADMIN_NAV`: `[{ label: "Studio admin", href: "/admin" }, INBOX, { label: "Public site", href: "/" }]`

`GUEST_NAV`, the footer lists and `footerAccountLinks` don't change.

Done when: `npm run checks` passes and the header (bar at `lg` and up, drawer below) shows Inbox before My account for
the owner and after Studio admin for the admin.

## Behaviour the tests must cover

Mailer and cap (integration)
- A send saves one `DemoEmail` in the given demo session with every field as given, `readAt` null.
- After 101 sends to one demo, exactly the newest 100 remain; another demo's messages are untouched.
- Deleting the demo session deletes its messages.

Booking emails (unit, pure builders)
- Confirmation subject, each paragraph and the sign-off exactly as in the description, for one dog ("is") and several
  ("are", "A, B and C"), Doga (`ownerAttends`) and a non-Doga class, London times either side of a clock change.
- Cancellation subject, paragraphs and sign-off exactly; dog names joined the same way.
- `inboxPreview` uses the line after the greeting, falls back to the only line; `formatAddress`; `sentLabel` in London time.

Booking actions (integration, real database)
- A successful booking adds a confirmation to that demo's inbox, to "Demo dog owner <owner…@nama-stay.demo>" from
  "Nama-Stay <hello@nama-stay.example>", naming the class, instructor, times and dogs.
- A successful cancellation adds a cancellation email naming every dog that was on the booking.
- Refused bookings (full, started, no dogs, unbookable, missing session) and already-cancelled or started cancels send
  nothing.
- If `mailer.send` throws (or rejects), the booking (and separately the cancellation) still commits, the action still
  redirects to `/account` with the normal flash, and the error log carries ids only.
- No log line contains a subject, body text, address, dog name or class name.

Inbox DAL and mark read (integration)
- Signed out (and expired): the DAL reads throw and `markEmailRead` returns the DAL error, before any Prisma call (unit).
- Owner and admin of one demo see the same list, newest first, and the same read state.
- Another demo's message id is null from `findInboxEmail` and a no-op for `markEmailRead` (its `readAt` stays null).
- `markEmailRead` sets `readAt` once; a second call leaves the first `readAt` unchanged; a non-id string is a no-op.

Pages (unit, mocked DAL)
- `/inbox`: info alert copy, list with `aria-label="Messages"`, a "New" badge only on unread rows, date and preview;
  the empty state's title, body and "View timetable" link; the error boundary's alert and Try again.
- `/inbox/[id]`: breadcrumb "Back to inbox", the "Demo only" alert, an `article` labelled by the subject `h1`, From,
  To, Date, every paragraph and the sign-off; `MarkRead` rendered only when unread; `notFound()` when the DAL returns
  null; a body containing `<b>` or `<script>` text renders as text, not markup.
- `MarkRead` calls `markEmailRead` once after mount and shows nothing when it rejects.
- Signed out, `requireUserPage("/inbox/x")` redirects to `/sign-in?next=%2Finbox%2Fx`; with no argument it still
  redirects to `/sign-in`; expired goes to `/sign-in?expired=1`. The proxy's `authorized` callback does the same for
  `/inbox` and `/inbox/...`, and still lets public pages through.

Navigation
- Owner nav: Classes, Timetable, My dogs, Instructors, FAQ, Inbox, My account. Admin nav: Studio admin, Inbox, Public
  site. Guest nav unchanged.

Accessibility (Playwright)
- `/inbox` (empty and with a message) and `/inbox/[id]` as owner, and `/inbox` as admin, pass axe at phone and desktop
  sizes.

Existing tests that this plan's behaviour changes (the test writer updates them; none is deleted):
- `__tests__/unit/lib/site/navigation.test.ts`: the owner and admin nav lists now include Inbox, and "never links an
  unbuilt page" must no longer count `inbox` as unbuilt.
- `__tests__/unit/components/SiteHeader.test.tsx`: the owner's link list includes Inbox, and the `UNBUILT` pattern
  must drop `inbox`.
- `__tests__/integration/app/actions/bookings.test.ts`: still passes as is, but now writes `DemoEmail` rows; any
  whole-table count it makes is unaffected.

## Out of scope

- The contact form and its messages (`contact-form`); the interface already accepts a message to `STUDIO_ADDRESS`.
- A real provider (`real-email-provider`, v2), HTML email, attachments.
- An unread count in the nav, deleting or archiving, search, pagination.
- Waitlist and admin-cancel notifications.
- Linking "A confirmation is in the demo inbox." in the booking flash to `/inbox`.

## Assumptions

- The heading "takes focus on navigation as other pages do": no page in the app moves focus itself; they rely on
  `main`'s `tabIndex={-1}`, a unique `<title>` and Next's route announcer. The message page does the same: its `h1`
  gets `tabIndex={-1}` and the subject becomes the page title through `generateMetadata`. No focus script is added.
- The admin's empty state also offers "View timetable" (the public timetable), as the description gives one empty state.
- Sent dates read "19 Dec, 14:05" (the design's format) in both the list and the message's Date line.
- The address and the My bookings URL in the email are plain text, not links, because messages are shown as stored.
- The My bookings URL is built from `siteUrl()` (`NEXT_PUBLIC_SITE_URL`, falling back to the public hostname).
- The owner nav now has seven links. If the desktop bar crowds at exactly 1024px, that is a header layout change for
  a later fix, not part of this feature.
```
