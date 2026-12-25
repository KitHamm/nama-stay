"use server";

import { revalidatePath } from "next/cache";
import { err, ok, type ActionResponse } from "@kithamm/action-response";
import { createLogger } from "@kithamm/logger";
import { isDalError, requireAdmin } from "@/lib/dal";
import { BOOKING_SESSION_GONE_MESSAGE, isRecordId } from "@/lib/bookings/booking-rules";
import { ACCOUNT_PATH } from "@/lib/bookings/flash";
import { bookSessionPath } from "@/lib/bookings/links";
import { lockSessions } from "@/lib/bookings/session-locks";
import {
	MAX_CANCELLED_SESSIONS,
	SESSION_ALREADY_CANCELLED_MESSAGE,
	SESSION_CANCEL_DONE_MESSAGE,
	SESSION_CANCEL_FAILED_MESSAGE,
	SESSION_CANCEL_LIMIT_MESSAGE,
	SESSION_CANCEL_STARTED_MESSAGE,
} from "@/lib/admin/studio-rules";
import { ADMIN_CLASSES_PATH, ADMIN_PATH, adminSessionPath } from "@/lib/admin/paths";
import { lockStudio } from "@/lib/admin/studio-locks";
import { sessionCancelledEmail } from "@/lib/email/booking-emails";
import { sendOwnerEmail } from "@/lib/email/send-owner-email";
import { prisma } from "@/lib/prisma";
import { sessionName } from "@/lib/studio/session-name";
import { TIMETABLE_PATH } from "@/lib/studio/timetable";
import { toError } from "@/lib/to-error";
import { WAITLIST_ORDER } from "@/lib/waitlist/waitlist-rules";

// Ids only in logs: a dog's or owner's name is never written.
const log = createLogger("studioSessionActions");

type CancelOutcome =
	| {
			kind: "cancelled";
			className: string;
			startsAt: Date;
			/** The visitor's owner login, when any of its dogs were booked, held or waiting. Null when there is nobody to tell. */
			ownerUserId: string | null;
			bookedDogNames: string[];
			waitlistDogNames: string[];
	  }
	| { kind: "gone" }
	| { kind: "already-cancelled" }
	| { kind: "started" }
	| { kind: "limit" };

/**
 * The admin cancels one upcoming session. Its bookings stay as a record and its waitlist places are deleted. The studio lock
 * holds the limit under parallel cancels and keeps slot edits out; the session lock is the one booking takes.
 */
export async function cancelSession(sessionId: string): Promise<ActionResponse> {
	const admin = await requireAdmin();
	if (isDalError(admin)) return admin;
	const { demoSessionId, id: userId } = admin.user;
	if (!isRecordId(sessionId)) {
		log.warn("Refused session cancel, not a session id", { userId });
		return err(BOOKING_SESSION_GONE_MESSAGE, "NOT_FOUND");
	}

	let outcome: CancelOutcome;
	try {
		outcome = await prisma.$transaction(async (tx): Promise<CancelOutcome> => {
			await lockStudio(tx, demoSessionId);
			await lockSessions(tx, demoSessionId, [sessionId]);
			// Read after the locks, so a cancel that waited past the start is refused.
			const now = new Date();
			const session = await tx.classSession.findFirst({
				where: { id: sessionId, demoSessionId },
				select: {
					startsAt: true,
					cancelledAt: true,
					title: true,
					classType: { select: { name: true } },
					// The visitor's dogs only: a studio regular has no login, so there is nobody to write to.
					bookingDogs: {
						where: { booking: { ownerUserId: { not: null } } },
						orderBy: [{ dog: { createdAt: "asc" } }, { dog: { id: "asc" } }],
						select: { dog: { select: { name: true } }, booking: { select: { ownerUserId: true } } },
					},
					waitlistEntries: { orderBy: WAITLIST_ORDER, select: { ownerUserId: true, dog: { select: { name: true } } } },
				},
			});
			if (!session) return { kind: "gone" };
			if (session.cancelledAt) return { kind: "already-cancelled" };
			if (session.startsAt.getTime() <= now.getTime()) return { kind: "started" };
			const cancelled = await tx.classSession.count({ where: { demoSessionId, cancelledAt: { not: null } } });
			if (cancelled >= MAX_CANCELLED_SESSIONS) return { kind: "limit" };
			await tx.classSession.update({ where: { id: sessionId }, data: { cancelledAt: now } });
			// Not settled: nothing is offered on and no hold-ended email is sent. The one email below covers these dogs.
			await tx.waitlistEntry.deleteMany({ where: { classSessionId: sessionId, demoSessionId } });
			return {
				kind: "cancelled",
				className: sessionName(session),
				startsAt: session.startsAt,
				// A demo has exactly one owner login, so the first row's owner is everyone's.
				ownerUserId: session.bookingDogs[0]?.booking.ownerUserId ?? session.waitlistEntries[0]?.ownerUserId ?? null,
				bookedDogNames: session.bookingDogs.map((row) => row.dog.name),
				waitlistDogNames: session.waitlistEntries.map((entry) => entry.dog.name),
			};
		});
	} catch (error) {
		log.error("Failed to cancel a session", { userId, sessionId }, toError(error));
		return err(SESSION_CANCEL_FAILED_MESSAGE, "SERVER");
	}

	// After the commit, best effort, as booking emails are. A cancel that stands is never undone by a failed send.
	if (outcome.kind === "cancelled" && outcome.ownerUserId !== null) {
		await sendOwnerEmail(
			{ demoSessionId, ownerUserId: outcome.ownerUserId },
			sessionCancelledEmail({
				bookedDogNames: outcome.bookedDogNames,
				waitlistDogNames: outcome.waitlistDogNames,
				className: outcome.className,
				startsAt: outcome.startsAt,
			}),
			{ sessionId },
		);
	}

	// Whatever the outcome, so a stale page catches up.
	revalidatePath(ADMIN_PATH);
	// A cancelled special leaves the Special sessions tab.
	revalidatePath(ADMIN_CLASSES_PATH);
	revalidatePath(TIMETABLE_PATH);
	revalidatePath(ACCOUNT_PATH);
	revalidatePath(adminSessionPath(sessionId));
	revalidatePath(bookSessionPath(sessionId));

	if (outcome.kind === "gone") {
		log.warn("Refused session cancel, session gone", { userId, sessionId });
		return err(BOOKING_SESSION_GONE_MESSAGE, "NOT_FOUND");
	}
	if (outcome.kind === "already-cancelled") {
		log.warn("Refused session cancel, already cancelled", { userId, sessionId });
		return err(SESSION_ALREADY_CANCELLED_MESSAGE, "CONFLICT");
	}
	if (outcome.kind === "started") {
		log.warn("Refused session cancel, session started", { userId, sessionId });
		return err(SESSION_CANCEL_STARTED_MESSAGE, "CONFLICT");
	}
	if (outcome.kind === "limit") {
		log.warn("Refused session cancel, demo at the cancelled-session limit", { userId, sessionId });
		return err(SESSION_CANCEL_LIMIT_MESSAGE, "CONFLICT");
	}
	log.info("Cancelled a session", { userId, sessionId });
	return ok(SESSION_CANCEL_DONE_MESSAGE);
}
