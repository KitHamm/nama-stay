import "server-only";
import { bookSessionPath } from "@/lib/bookings/links";
import { sendOwnerEmail } from "@/lib/email/send-owner-email";
import { holdLapsedEmail, spotHeldEmail } from "@/lib/email/waitlist-emails";
import { siteUrl } from "@/lib/site/site-url";
import type { WaitlistEvents } from "@/lib/waitlist/settle-session";

/**
 * Sends the emails for what settling did. Call it after the transaction commits, never inside it. Lapses go first, so an
 * owner hears a hold ended before a new one is offered. It never throws: sendOwnerEmail doesn't.
 */
export async function sendWaitlistEmails(demoSessionId: string, events: WaitlistEvents): Promise<void> {
	const now = new Date();
	for (const lapse of events.lapses) {
		await sendOwnerEmail(
			{ demoSessionId, ownerUserId: lapse.ownerUserId },
			holdLapsedEmail({
				dogNames: lapse.dogNames,
				className: lapse.className,
				startsAt: lapse.startsAt,
				deadline: lapse.deadline,
				now,
			}),
			{ sessionId: lapse.sessionId },
		);
	}
	for (const offer of events.offers) {
		await sendOwnerEmail(
			{ demoSessionId, ownerUserId: offer.ownerUserId },
			spotHeldEmail({
				dogNames: offer.dogNames,
				className: offer.className,
				instructorName: offer.instructorName,
				startsAt: offer.startsAt,
				endsAt: offer.endsAt,
				deadline: offer.deadline,
				bookUrl: new URL(bookSessionPath(offer.sessionId), siteUrl()).href,
				now,
			}),
			{ sessionId: offer.sessionId },
		);
	}
}
