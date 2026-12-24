"use server";

import { err, type ActionResponse, type ResponseError, type ResponseErrorPayload } from "@kithamm/action-response";
import { createLogger } from "@kithamm/logger";
import { isDalError, requireOwner } from "@/lib/dal";
import { refusal, flashToAccount, readDogIds } from "@/lib/bookings/action-helpers";
import { lockOwnerDogs, lockSessions } from "@/lib/bookings/session-locks";
import {
	BOOKING_CANCEL_FAILED_MESSAGE,
	BOOKING_SAVE_FAILED_MESSAGE,
	BOOKING_SESSION_GONE_MESSAGE,
	isRecordId,
	type BookingProblem,
	type BookingProblemPayload,
} from "@/lib/bookings/booking-rules";
import { ACCOUNT_PATH } from "@/lib/bookings/flash";
import { bookingCancellationEmail, bookingConfirmationEmail } from "@/lib/email/booking-emails";
import { sendOwnerEmail } from "@/lib/email/send-owner-email";
import { isPrismaError, prisma } from "@/lib/prisma";
import { siteUrl } from "@/lib/site/site-url";
import { spotsLeft } from "@/lib/studio/timetable";
import { toError } from "@/lib/to-error";
import { HELD_SPOT_WHERE } from "@/lib/waitlist/waitlist-rules";
import { sendWaitlistEmails } from "@/lib/waitlist/send-waitlist-emails";
import { noWaitlistEvents, settleSession, type WaitlistEvents } from "@/lib/waitlist/settle-session";

// Never log dog, owner or class names: ids only.
const log = createLogger("bookingActions");

export type BookingFormResponse = ResponseError | ResponseErrorPayload<BookingProblemPayload>;

type BookOutcome =
	| {
			kind: "booked";
			dogNames: string[];
			className: string;
			ownerAttends: boolean;
			instructorName: string;
			startsAt: Date;
			endsAt: Date;
	  }
	| { kind: "missing" }
	| { kind: "refused"; problem: BookingProblem };

export async function bookSession(
	sessionId: string,
	_prev: BookingFormResponse | undefined,
	formData: FormData,
): Promise<BookingFormResponse> {
	const session = await requireOwner();
	if (isDalError(session)) return session;
	const { demoSessionId, id: ownerUserId } = session.user;
	if (!isRecordId(sessionId)) {
		log.warn("Refused booking, not a session id", { userId: ownerUserId });
		return err(BOOKING_SESSION_GONE_MESSAGE, "NOT_FOUND");
	}

	// Refusals re-render the booking page (revalidatePath), so the panel shows the current state, and echo the selection.
	const refuse = (problem: BookingProblem, selected: string[]): ResponseErrorPayload<BookingProblemPayload> => {
		log.warn(`Refused booking, ${problem.kind}`, { userId: ownerUserId, sessionId });
		return refusal(sessionId, problem, selected);
	};

	const dogIds = readDogIds(formData);
	if (dogIds === null) return refuse({ kind: "unbookable" }, []);
	if (dogIds.length === 0) return refuse({ kind: "no-dogs" }, []);

	let outcome: BookOutcome;
	// Settling a session can free spots (ending lapsed holds), so its waitlist emails go out even when the booking is refused.
	let events: WaitlistEvents = noWaitlistEvents();
	try {
		outcome = await prisma.$transaction(async (tx): Promise<BookOutcome> => {
			// Bookings for one session run one at a time from here: the count and the insert can't interleave (standards §5).
			await lockSessions(tx, demoSessionId, [sessionId]);
			const now = new Date();
			const classSession = await tx.classSession.findFirst({
				where: { id: sessionId, demoSessionId },
				select: {
					startsAt: true,
					endsAt: true,
					capacity: true,
					classType: { select: { name: true, ownerAttends: true } },
					instructor: { select: { name: true } },
				},
			});
			if (!classSession) return { kind: "missing" };
			if (classSession.startsAt.getTime() <= now.getTime()) return { kind: "refused", problem: { kind: "started" } };
			// Ends lapsed holds first, so the spots counted below are the live ones.
			events = await settleSession(tx, { demoSessionId, sessionId, now });
			// Locked too, so a removal in another tab can't soft-delete a dog between this check and the insert.
			await lockOwnerDogs(tx, { demoSessionId, ownerUserId }, dogIds);
			const dogs = await tx.dog.findMany({
				where: { id: { in: dogIds }, demoSessionId, ownerUserId, removedAt: null },
				orderBy: [{ createdAt: "asc" }, { id: "asc" }],
				select: { name: true },
			});
			if (dogs.length !== dogIds.length) return { kind: "refused", problem: { kind: "unbookable" } };
			// Already-booked before full, so a double-click's second submit says "already booked", not "full". A dog on the
			// waitlist here is taken too: its place is joined, not booked.
			const already = await tx.bookingDog.count({ where: { classSessionId: sessionId, dogId: { in: dogIds } } });
			const waiting = await tx.waitlistEntry.count({ where: { classSessionId: sessionId, dogId: { in: dogIds } } });
			if (already > 0 || waiting > 0) return { kind: "refused", problem: { kind: "unbookable" } };
			const booked = await tx.bookingDog.count({ where: { classSessionId: sessionId } });
			const held = await tx.waitlistEntry.count({ where: { classSessionId: sessionId, ...HELD_SPOT_WHERE } });
			const left = spotsLeft(classSession.capacity, booked + held);
			if (left === 0) return { kind: "refused", problem: { kind: "full" } };
			if (dogIds.length > left) {
				return { kind: "refused", problem: { kind: "too-many", requested: dogIds.length, spotsLeft: left } };
			}
			await tx.booking.create({
				data: {
					demoSessionId,
					classSessionId: sessionId,
					ownerUserId,
					dogs: { create: dogIds.map((dogId) => ({ dogId, demoSessionId, classSessionId: sessionId })) },
				},
				select: { id: true },
			});
			return {
				kind: "booked",
				dogNames: dogs.map((dog) => dog.name),
				className: classSession.classType.name,
				ownerAttends: classSession.classType.ownerAttends,
				instructorName: classSession.instructor.name,
				startsAt: classSession.startsAt,
				endsAt: classSession.endsAt,
			};
		});
	} catch (error) {
		// A dog booked in another tab (unique) or removed in another tab (foreign key) is the same answer as a refusal.
		if (isPrismaError(error, "P2002") || isPrismaError(error, "P2003")) return refuse({ kind: "unbookable" }, dogIds);
		log.error("Failed to book a session", { userId: ownerUserId, sessionId }, toError(error));
		return err(BOOKING_SAVE_FAILED_MESSAGE, "SERVER");
	}

	// After the commit, best effort. A refusal still committed any settling, so its emails go out too.
	await sendWaitlistEmails(demoSessionId, events);
	if (outcome.kind === "missing") {
		log.warn("Refused booking, session not found", { userId: ownerUserId, sessionId });
		return err(BOOKING_SESSION_GONE_MESSAGE, "NOT_FOUND");
	}
	if (outcome.kind === "refused") return refuse(outcome.problem, dogIds);
	log.info("Booked a session", { userId: ownerUserId, sessionId, dogs: dogIds.length });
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
	return flashToAccount({
		kind: "booked",
		dogs: outcome.dogNames,
		className: outcome.className,
		startsAt: outcome.startsAt.toISOString(),
	});
}

export async function cancelBooking(bookingId: string): Promise<ActionResponse> {
	const session = await requireOwner();
	if (isDalError(session)) return session;
	const { demoSessionId, id: ownerUserId } = session.user;
	// A made-up id behaves as a booking that is already gone.
	if (!isRecordId(bookingId)) {
		log.warn("Refused cancel, not a booking id", { userId: ownerUserId });
		return flashToAccount({ kind: "already-cancelled" });
	}

	type CancelOutcome =
		{ kind: "cancelled"; className: string; startsAt: Date; dogNames: string[] } | { kind: "already-cancelled" } | { kind: "started" };
	let outcome: CancelOutcome;
	let events: WaitlistEvents = noWaitlistEvents();
	try {
		outcome = await prisma.$transaction(async (tx): Promise<CancelOutcome> => {
			const found = await tx.booking.findFirst({
				where: { id: bookingId, demoSessionId, ownerUserId },
				select: { classSessionId: true },
			});
			if (!found) return { kind: "already-cancelled" };
			await lockSessions(tx, demoSessionId, [found.classSessionId]);
			const now = new Date();
			// Read again under the lock: the booking may have gone or started while this waited.
			const booking = await tx.booking.findFirst({
				where: { id: bookingId, demoSessionId, ownerUserId },
				select: {
					classSession: { select: { startsAt: true, classType: { select: { name: true } } } },
					// Not filtered by removedAt: the email names every dog on the booking.
					dogs: {
						orderBy: [{ dog: { createdAt: "asc" } }, { dog: { id: "asc" } }],
						select: { dog: { select: { name: true } } },
					},
				},
			});
			if (!booking) return { kind: "already-cancelled" };
			if (booking.classSession.startsAt.getTime() <= now.getTime()) return { kind: "started" };
			// The scope and the cutoff are in the write too. Its dog rows cascade.
			const { count } = await tx.booking.deleteMany({
				where: { id: bookingId, demoSessionId, ownerUserId, classSession: { startsAt: { gt: now } } },
			});
			// A freed spot goes to the line (or on sale) in the same transaction.
			events = await settleSession(tx, { demoSessionId, sessionId: found.classSessionId, now });
			// Zero rows: it was cancelled in another tab between the read and the delete.
			return count === 0
				? { kind: "already-cancelled" }
				: {
						kind: "cancelled",
						className: booking.classSession.classType.name,
						startsAt: booking.classSession.startsAt,
						dogNames: booking.dogs.map((row) => row.dog.name),
					};
		});
	} catch (error) {
		log.error("Failed to cancel a booking", { userId: ownerUserId, bookingId }, toError(error));
		return err(BOOKING_CANCEL_FAILED_MESSAGE, "SERVER");
	}

	if (outcome.kind === "already-cancelled") {
		log.warn("Refused cancel, booking already gone", { userId: ownerUserId, bookingId });
		await sendWaitlistEmails(demoSessionId, events);
		return flashToAccount({ kind: "already-cancelled" });
	}
	if (outcome.kind === "started") {
		log.warn("Refused cancel, session already started", { userId: ownerUserId, bookingId });
		return flashToAccount({ kind: "started" });
	}
	log.info("Cancelled a booking", { userId: ownerUserId, bookingId });
	await sendOwnerEmail(
		{ demoSessionId, ownerUserId },
		bookingCancellationEmail({ dogNames: outcome.dogNames, className: outcome.className, startsAt: outcome.startsAt }),
		{ bookingId },
	);
	await sendWaitlistEmails(demoSessionId, events);
	return flashToAccount({ kind: "cancelled", className: outcome.className, startsAt: outcome.startsAt.toISOString() });
}
