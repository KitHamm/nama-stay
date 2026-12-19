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
