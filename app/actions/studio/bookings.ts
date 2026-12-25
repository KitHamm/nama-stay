"use server";

import { revalidatePath } from "next/cache";
import { err, ok, type ActionResponse } from "@kithamm/action-response";
import { createLogger } from "@kithamm/logger";
import { isDalError, requireAdmin } from "@/lib/dal";
import { isRecordId } from "@/lib/bookings/booking-rules";
import { ACCOUNT_PATH } from "@/lib/bookings/flash";
import { lockSessions } from "@/lib/bookings/session-locks";
import { ADMIN_PATH, adminSessionPath } from "@/lib/admin/paths";
import {
	ADMIN_CANCEL_FAILED_MESSAGE,
	ADMIN_CANCEL_GONE_MESSAGE,
	ADMIN_CANCEL_STARTED_MESSAGE,
	bookingCancelledMessage,
	SESSION_WAS_CANCELLED_MESSAGE,
} from "@/lib/admin/studio-rules";
import { sendOwnerEmail } from "@/lib/email/send-owner-email";
import { studioCancellationEmail } from "@/lib/email/waitlist-emails";
import { prisma } from "@/lib/prisma";
import { sessionName } from "@/lib/studio/session-name";
import { TIMETABLE_PATH } from "@/lib/studio/timetable";
import { toError } from "@/lib/to-error";
import { sendWaitlistEmails } from "@/lib/waitlist/send-waitlist-emails";
import { noWaitlistEvents, settleSession, type WaitlistEvents } from "@/lib/waitlist/settle-session";

// Ids only in logs: a dog's or owner's name is never written.
const log = createLogger("studioBookingActions");

type CancelOutcome =
	| {
			kind: "cancelled";
			sessionId: string;
			ownerUserId: string | null;
			className: string;
			startsAt: Date;
			dogNames: string[];
	  }
	| { kind: "gone"; sessionId: string | null }
	| { kind: "started"; sessionId: string }
	| { kind: "session-cancelled"; sessionId: string };

/**
 * The admin cancels a whole booking of the demo, a regular's or the visitor's, and frees its spots for the waitlist. No
 * studio lock: it changes no class type or slot.
 */
export async function cancelBookingAsStudio(bookingId: string): Promise<ActionResponse> {
	const admin = await requireAdmin();
	if (isDalError(admin)) return admin;
	const { demoSessionId, id: userId } = admin.user;
	if (!isRecordId(bookingId)) {
		log.warn("Refused studio cancel, not a booking id", { userId });
		return err(ADMIN_CANCEL_GONE_MESSAGE, "NOT_FOUND");
	}

	let outcome: CancelOutcome;
	let events: WaitlistEvents = noWaitlistEvents();
	try {
		outcome = await prisma.$transaction(async (tx): Promise<CancelOutcome> => {
			const found = await tx.booking.findFirst({
				where: { id: bookingId, demoSessionId },
				select: { classSessionId: true },
			});
			if (!found) return { kind: "gone", sessionId: null };
			await lockSessions(tx, demoSessionId, [found.classSessionId]);
			const now = new Date();
			// Read again under the lock: the booking may have gone or started while this waited.
			const booking = await tx.booking.findFirst({
				where: { id: bookingId, demoSessionId },
				select: {
					ownerUserId: true,
					classSession: { select: { startsAt: true, cancelledAt: true, title: true, classType: { select: { name: true } } } },
					dogs: {
						orderBy: [{ dog: { createdAt: "asc" } }, { dog: { id: "asc" } }],
						select: { dog: { select: { name: true } } },
					},
				},
			});
			const sessionId = found.classSessionId;
			if (!booking) return { kind: "gone", sessionId };
			if (booking.classSession.cancelledAt) return { kind: "session-cancelled", sessionId };
			if (booking.classSession.startsAt.getTime() <= now.getTime()) return { kind: "started", sessionId };
			await tx.booking.delete({ where: { id: bookingId } });
			// The freed spots go to the line, or on sale, in this same transaction.
			events = await settleSession(tx, { demoSessionId, sessionId, now });
			return {
				kind: "cancelled",
				sessionId,
				ownerUserId: booking.ownerUserId,
				className: sessionName(booking.classSession),
				startsAt: booking.classSession.startsAt,
				dogNames: booking.dogs.map((row) => row.dog.name),
			};
		});
	} catch (error) {
		log.error("Failed to cancel a booking as the studio", { userId, bookingId }, toError(error));
		return err(ADMIN_CANCEL_FAILED_MESSAGE, "SERVER");
	}

	// After the commit, best effort. The visitor's inbox gets the cancellation; a regular has no login, so nothing is sent.
	if (outcome.kind === "cancelled" && outcome.ownerUserId !== null) {
		await sendOwnerEmail(
			{ demoSessionId, ownerUserId: outcome.ownerUserId },
			studioCancellationEmail({ dogNames: outcome.dogNames, className: outcome.className, startsAt: outcome.startsAt }),
			{ bookingId },
		);
	}
	await sendWaitlistEmails(demoSessionId, events);

	revalidatePath(ADMIN_PATH);
	revalidatePath(TIMETABLE_PATH);
	revalidatePath(ACCOUNT_PATH);
	if (outcome.sessionId) revalidatePath(adminSessionPath(outcome.sessionId));

	if (outcome.kind === "gone") {
		log.warn("Refused studio cancel, booking already gone", { userId, bookingId });
		return err(ADMIN_CANCEL_GONE_MESSAGE, "NOT_FOUND");
	}
	if (outcome.kind === "started") {
		log.warn("Refused studio cancel, session already started", { userId, bookingId });
		return err(ADMIN_CANCEL_STARTED_MESSAGE, "CONFLICT");
	}
	if (outcome.kind === "session-cancelled") {
		log.warn("Refused studio cancel, session cancelled", { userId, bookingId });
		return err(SESSION_WAS_CANCELLED_MESSAGE, "CONFLICT");
	}
	log.info("Cancelled a booking as the studio", { userId, bookingId });

	// Every offer from one settling shares a deadline, so the flash names all the dogs offered with the first one's.
	const offeredNames = events.offers.flatMap((offer) => offer.dogNames);
	const offer = events.offers.length > 0 ? { dogNames: offeredNames, deadline: events.offers[0].deadline } : undefined;
	return ok(bookingCancelledMessage(offer, new Date()));
}
