"use server";

import { err, type ActionResponse } from "@kithamm/action-response";
import { createLogger } from "@kithamm/logger";
import { isDalError, requireOwner } from "@/lib/dal";
import type { BookingFormResponse } from "@/app/actions/bookings";
import { flashToAccount, readDogIds, refusal } from "@/lib/bookings/action-helpers";
import { lockOwnerDogs, lockSessions } from "@/lib/bookings/session-locks";
import { BOOKING_SAVE_FAILED_MESSAGE, BOOKING_SESSION_GONE_MESSAGE, isRecordId, type BookingProblem } from "@/lib/bookings/booking-rules";
import { ACCOUNT_PATH } from "@/lib/bookings/flash";
import { bookingConfirmationEmail } from "@/lib/email/booking-emails";
import { sendOwnerEmail } from "@/lib/email/send-owner-email";
import { isPrismaError, prisma } from "@/lib/prisma";
import { siteUrl } from "@/lib/site/site-url";
import { spotsLeft } from "@/lib/studio/timetable";
import { toError } from "@/lib/to-error";
import { sendWaitlistEmails } from "@/lib/waitlist/send-waitlist-emails";
import { noWaitlistEvents, settleSession, type WaitlistEvents } from "@/lib/waitlist/settle-session";
import {
	HELD_SPOT_WHERE,
	HOLD_DECLINE_FAILED_MESSAGE,
	WAITLIST_JOIN_FAILED_MESSAGE,
	WAITLIST_LEAVE_FAILED_MESSAGE,
} from "@/lib/waitlist/waitlist-rules";
import { MAX_DOGS } from "@/lib/dogs/dog-rules";

// Ids only in logs: never a dog's or owner's name.
const log = createLogger("waitlistActions");

/**
 * Whether the deadline the form showed for this dog has passed. The job may have deleted the hold already, so this is the
 * only way to say "This hold has ended" rather than "no longer". It chooses the wording and nothing else.
 */
function shownDeadlinePassed(formData: FormData, dogId: string, now: Date): boolean {
	const shown = formData.get(`until:${dogId}`);
	return typeof shown === "string" && Date.parse(shown) <= now.getTime();
}

type SessionRow = { startsAt: Date; endsAt: Date; capacity: number };

/** The session's dates and capacity, read under the session lock. Missing is null; started is for the caller to refuse. */
async function loadSession(tx: Pick<typeof prisma, "classSession">, demoSessionId: string, sessionId: string): Promise<SessionRow | null> {
	return tx.classSession.findFirst({
		where: { id: sessionId, demoSessionId },
		select: { startsAt: true, endsAt: true, capacity: true },
	});
}

type JoinOutcome = { kind: "joined"; dogNames: string[] } | { kind: "missing" } | { kind: "refused"; problem: BookingProblem };

/** Puts the owner's dogs on a full session's waitlist, one place each, in list order. */
export async function joinWaitlist(
	sessionId: string,
	_prev: BookingFormResponse | undefined,
	formData: FormData,
): Promise<BookingFormResponse> {
	const session = await requireOwner();
	if (isDalError(session)) return session;
	const { demoSessionId, id: ownerUserId } = session.user;
	if (!isRecordId(sessionId)) {
		log.warn("Refused waitlist join, not a session id", { userId: ownerUserId });
		return err(BOOKING_SESSION_GONE_MESSAGE, "NOT_FOUND");
	}

	const refuse = (problem: BookingProblem, selected: string[]) => {
		log.warn(`Refused waitlist join, ${problem.kind}`, { userId: ownerUserId, sessionId });
		return refusal(sessionId, problem, selected);
	};

	const dogIds = readDogIds(formData);
	if (dogIds === null) return refuse({ kind: "unjoinable" }, []);
	if (dogIds.length === 0) return refuse({ kind: "no-dogs" }, []);

	let outcome: JoinOutcome;
	// Settling can free spots (ending lapsed holds), so its emails go out even when the join is refused.
	let events: WaitlistEvents = noWaitlistEvents();
	try {
		outcome = await prisma.$transaction(async (tx): Promise<JoinOutcome> => {
			await lockSessions(tx, demoSessionId, [sessionId]);
			const now = new Date();
			const classSession = await loadSession(tx, demoSessionId, sessionId);
			if (!classSession) return { kind: "missing" };
			if (classSession.startsAt.getTime() <= now.getTime()) return { kind: "refused", problem: { kind: "started" } };
			events = await settleSession(tx, { demoSessionId, sessionId, now });
			await lockOwnerDogs(tx, { demoSessionId, ownerUserId }, dogIds);
			const dogs = await tx.dog.findMany({
				where: { id: { in: dogIds }, demoSessionId, ownerUserId, removedAt: null },
				orderBy: [{ createdAt: "asc" }, { id: "asc" }],
				select: { id: true, name: true },
			});
			if (dogs.length !== dogIds.length) return { kind: "refused", problem: { kind: "unjoinable" } };
			// A dog already booked in, or already waiting, can't take another place.
			const booked = await tx.bookingDog.count({ where: { classSessionId: sessionId, dogId: { in: dogIds } } });
			const waiting = await tx.waitlistEntry.count({ where: { classSessionId: sessionId, dogId: { in: dogIds } } });
			if (booked > 0 || waiting > 0) return { kind: "refused", problem: { kind: "unjoinable" } };
			// Only a full session has a waitlist. Held spots count as taken.
			const bookedDogs = await tx.bookingDog.count({ where: { classSessionId: sessionId } });
			const held = await tx.waitlistEntry.count({ where: { classSessionId: sessionId, ...HELD_SPOT_WHERE } });
			if (spotsLeft(classSession.capacity, bookedDogs + held) > 0) return { kind: "refused", problem: { kind: "spots-open" } };
			// Dogs joined together share joinedAt, so the line goes by the dog lists' order.
			await tx.waitlistEntry.createMany({
				data: dogs.map((dog) => ({ demoSessionId, classSessionId: sessionId, ownerUserId, dogId: dog.id, joinedAt: now })),
			});
			return { kind: "joined", dogNames: dogs.map((dog) => dog.name) };
		});
	} catch (error) {
		// A dog removed or joined in another tab is the same answer as a refusal.
		if (isPrismaError(error, "P2002") || isPrismaError(error, "P2003")) return refuse({ kind: "unjoinable" }, dogIds);
		log.error("Failed to join the waitlist", { userId: ownerUserId, sessionId }, toError(error));
		return err(WAITLIST_JOIN_FAILED_MESSAGE, "SERVER");
	}

	// After the commit, best effort.
	await sendWaitlistEmails(demoSessionId, events);
	if (outcome.kind === "missing") {
		log.warn("Refused waitlist join, session not found", { userId: ownerUserId, sessionId });
		return err(BOOKING_SESSION_GONE_MESSAGE, "NOT_FOUND");
	}
	if (outcome.kind === "refused") return refuse(outcome.problem, dogIds);
	log.info("Joined the waitlist", { userId: ownerUserId, sessionId, dogs: dogIds.length });
	return flashToAccount({ kind: "joined", dogs: outcome.dogNames });
}

type ClaimOutcome =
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

/** Books the ticked held spots as one booking. An unticked dog keeps its hold until the deadline. */
export async function claimSpots(
	sessionId: string,
	_prev: BookingFormResponse | undefined,
	formData: FormData,
): Promise<BookingFormResponse> {
	const session = await requireOwner();
	if (isDalError(session)) return session;
	const { demoSessionId, id: ownerUserId } = session.user;
	if (!isRecordId(sessionId)) {
		log.warn("Refused claim, not a session id", { userId: ownerUserId });
		return err(BOOKING_SESSION_GONE_MESSAGE, "NOT_FOUND");
	}

	const refuse = (problem: BookingProblem, selected: string[]) => {
		log.warn(`Refused claim, ${problem.kind}`, { userId: ownerUserId, sessionId });
		return refusal(sessionId, problem, selected);
	};

	const dogIds = readDogIds(formData);
	if (dogIds === null) return refuse({ kind: "unbookable" }, []);
	if (dogIds.length === 0) return refuse({ kind: "no-dogs" }, []);

	let outcome: ClaimOutcome;
	let events: WaitlistEvents = noWaitlistEvents();
	try {
		outcome = await prisma.$transaction(async (tx): Promise<ClaimOutcome> => {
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
			// Read before settling: the lapsed holds are about to end, and the answer below needs to know they were held.
			const lapsed = await tx.waitlistEntry.findMany({
				where: { classSessionId: sessionId, ownerUserId, dogId: { in: dogIds }, holdExpiresAt: { lte: now } },
				select: { dogId: true },
			});
			const lapsedIds = lapsed.map((entry) => entry.dogId);
			events = await settleSession(tx, { demoSessionId, sessionId, now });
			await lockOwnerDogs(tx, { demoSessionId, ownerUserId }, dogIds);
			const dogs = await tx.dog.findMany({
				where: { id: { in: dogIds }, demoSessionId, ownerUserId, removedAt: null },
				orderBy: [{ createdAt: "asc" }, { id: "asc" }],
				select: { id: true, name: true },
			});
			if (dogs.length !== dogIds.length) return { kind: "refused", problem: { kind: "unbookable" } };
			// Only the holds still live can be claimed.
			const holds = await tx.waitlistEntry.findMany({
				where: { classSessionId: sessionId, ownerUserId, dogId: { in: dogIds }, holdExpiresAt: { gt: now } },
				select: { dogId: true },
			});
			const heldIds = new Set(holds.map((entry) => entry.dogId));
			const missing = dogIds.filter((dogId) => !heldIds.has(dogId));
			if (missing.length > 0) {
				// "This hold has ended" when a missing dog's hold lapsed (the job may have removed it), else "no longer".
				const missingBooked = await tx.bookingDog.count({ where: { classSessionId: sessionId, dogId: { in: missing } } });
				const ended = missing.some((dogId) => lapsedIds.includes(dogId) || shownDeadlinePassed(formData, dogId, now));
				const problem: BookingProblem = missingBooked === 0 && ended ? { kind: "hold-ended" } : { kind: "unbookable" };
				return { kind: "refused", problem };
			}
			const already = await tx.bookingDog.count({ where: { classSessionId: sessionId, dogId: { in: dogIds } } });
			if (already > 0) return { kind: "refused", problem: { kind: "unbookable" } };
			// Each held spot was already counted as taken, so booking it changes no count.
			await tx.booking.create({
				data: {
					demoSessionId,
					classSessionId: sessionId,
					ownerUserId,
					dogs: { create: dogIds.map((dogId) => ({ dogId, demoSessionId, classSessionId: sessionId })) },
				},
				select: { id: true },
			});
			await tx.waitlistEntry.deleteMany({ where: { classSessionId: sessionId, ownerUserId, dogId: { in: dogIds } } });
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
		if (isPrismaError(error, "P2002") || isPrismaError(error, "P2003")) return refuse({ kind: "unbookable" }, dogIds);
		log.error("Failed to claim a spot", { userId: ownerUserId, sessionId }, toError(error));
		return err(BOOKING_SAVE_FAILED_MESSAGE, "SERVER");
	}

	await sendWaitlistEmails(demoSessionId, events);
	if (outcome.kind === "missing") {
		log.warn("Refused claim, session not found", { userId: ownerUserId, sessionId });
		return err(BOOKING_SESSION_GONE_MESSAGE, "NOT_FOUND");
	}
	if (outcome.kind === "refused") return refuse(outcome.problem, dogIds);
	log.info("Claimed a spot", { userId: ownerUserId, sessionId, dogs: dogIds.length });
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

/**
 * Gives up the owner's held spots for the dogs the dialog named, so a spot offered after the dialog opened isn't given up
 * unseen. The passed-on spots go to the next dogs in line.
 */
export async function declineSpots(sessionId: string, dogIds: string[]): Promise<ActionResponse> {
	const session = await requireOwner();
	if (isDalError(session)) return session;
	const { demoSessionId, id: ownerUserId } = session.user;
	const valid = Array.isArray(dogIds) && dogIds.length >= 1 && dogIds.length <= MAX_DOGS && dogIds.every(isRecordId);
	if (!isRecordId(sessionId) || !valid) {
		log.warn("Refused decline, bad input", { userId: ownerUserId });
		return flashToAccount({ kind: "not-waiting" });
	}

	type DeclineOutcome = { kind: "declined"; spots: number } | { kind: "missing" } | { kind: "started" } | { kind: "none" };
	let outcome: DeclineOutcome;
	let events: WaitlistEvents = noWaitlistEvents();
	try {
		outcome = await prisma.$transaction(async (tx): Promise<DeclineOutcome> => {
			await lockSessions(tx, demoSessionId, [sessionId]);
			const now = new Date();
			const classSession = await loadSession(tx, demoSessionId, sessionId);
			if (!classSession) return { kind: "missing" };
			if (classSession.startsAt.getTime() <= now.getTime()) return { kind: "started" };
			const { count } = await tx.waitlistEntry.deleteMany({
				where: { classSessionId: sessionId, demoSessionId, ownerUserId, dogId: { in: dogIds }, holdExpiresAt: { gt: now } },
			});
			// Only after the deletes: settling first could offer a spot to a dog this then deletes.
			events = await settleSession(tx, { demoSessionId, sessionId, now });
			return count === 0 ? { kind: "none" } : { kind: "declined", spots: count };
		});
	} catch (error) {
		log.error("Failed to give up a spot", { userId: ownerUserId, sessionId }, toError(error));
		return err(HOLD_DECLINE_FAILED_MESSAGE, "SERVER");
	}

	await sendWaitlistEmails(demoSessionId, events);
	if (outcome.kind === "started") {
		log.warn("Refused decline, session already started", { userId: ownerUserId, sessionId });
		return flashToAccount({ kind: "started" });
	}
	if (outcome.kind === "declined") {
		log.info("Gave up a spot", { userId: ownerUserId, sessionId, spots: outcome.spots });
		return flashToAccount({ kind: "declined", spots: outcome.spots });
	}
	log.warn("Refused decline, nothing held", { userId: ownerUserId, sessionId });
	return flashToAccount({ kind: "not-waiting" });
}

/** Takes the owner's dog off a session's waitlist. Leaving with a held spot passes it on. */
export async function leaveWaitlist(_prev: ActionResponse | undefined, formData: FormData): Promise<ActionResponse> {
	const session = await requireOwner();
	if (isDalError(session)) return session;
	const { demoSessionId, id: ownerUserId } = session.user;
	const entryId = formData.get("entry");
	if (!isRecordId(entryId)) {
		log.warn("Refused leave, not an entry id", { userId: ownerUserId });
		return flashToAccount({ kind: "not-waiting" });
	}

	type LeaveOutcome = { kind: "left"; dog: string } | { kind: "not-waiting" } | { kind: "started" };
	let outcome: LeaveOutcome;
	let events: WaitlistEvents = noWaitlistEvents();
	try {
		outcome = await prisma.$transaction(async (tx): Promise<LeaveOutcome> => {
			const found = await tx.waitlistEntry.findFirst({
				where: { id: entryId, demoSessionId, ownerUserId },
				select: { classSessionId: true },
			});
			if (!found) return { kind: "not-waiting" };
			await lockSessions(tx, demoSessionId, [found.classSessionId]);
			const now = new Date();
			// Read again under the lock: the entry may have gone, or the session started, while this waited.
			const entry = await tx.waitlistEntry.findFirst({
				where: { id: entryId, demoSessionId, ownerUserId },
				select: { holdExpiresAt: true, dog: { select: { name: true } }, classSession: { select: { startsAt: true } } },
			});
			if (!entry) return { kind: "not-waiting" };
			if (entry.classSession.startsAt.getTime() <= now.getTime()) return { kind: "started" };
			// A hold past its deadline is settled, not left: settling ends it, so the spot passes on.
			const lapsed = entry.holdExpiresAt !== null && entry.holdExpiresAt.getTime() <= now.getTime();
			if (!lapsed) await tx.waitlistEntry.delete({ where: { id: entryId } });
			events = await settleSession(tx, { demoSessionId, sessionId: found.classSessionId, now });
			return lapsed ? { kind: "not-waiting" } : { kind: "left", dog: entry.dog.name };
		});
	} catch (error) {
		log.error("Failed to leave the waitlist", { userId: ownerUserId, entryId }, toError(error));
		return err(WAITLIST_LEAVE_FAILED_MESSAGE, "SERVER");
	}

	await sendWaitlistEmails(demoSessionId, events);
	if (outcome.kind === "not-waiting") {
		log.warn("Refused leave, not waiting", { userId: ownerUserId, entryId });
		return flashToAccount({ kind: "not-waiting" });
	}
	if (outcome.kind === "started") {
		log.warn("Refused leave, session already started", { userId: ownerUserId, entryId });
		return flashToAccount({ kind: "started" });
	}
	log.info("Left the waitlist", { userId: ownerUserId, entryId });
	return flashToAccount({ kind: "left", dog: outcome.dog });
}
