"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { err, errForm, type ActionResponse } from "@kithamm/action-response";
import { createLogger } from "@kithamm/logger";
import { isDalError, requireOwner } from "@/lib/dal";
import { dogFormSchema, readDogFormData, type DogFormResponse } from "@/lib/dogs/dog-form";
import { DOG_CAP_MESSAGE, DOG_FORM_INVALID_MESSAGE, DOG_GONE_MESSAGE, DOG_SAVE_FAILED_MESSAGE, MAX_DOGS } from "@/lib/dogs/dog-rules";
import { DOG_FLASH_COOKIE, DOG_FLASH_MAX_AGE_SECONDS, DOG_FLASH_PATH, encodeDogFlash, type DogFlashKind } from "@/lib/dogs/flash";
import { ACCOUNT_PATH } from "@/lib/bookings/flash";
import { lockOwnerDogs, lockSessions } from "@/lib/bookings/session-locks";
import { isPrismaError, prisma } from "@/lib/prisma";
import { toError } from "@/lib/to-error";
import { TIMETABLE_PATH } from "@/lib/studio/timetable";
import { sendWaitlistEmails } from "@/lib/waitlist/send-waitlist-emails";
import { noWaitlistEvents, settleSessions, type WaitlistEvents } from "@/lib/waitlist/settle-session";

const log = createLogger("dogActions");

// Never log a dog's name, breed or notes (free text a visitor types): ids only.

const DOGS_PATH = "/dogs";
// cuids are 25 characters. Anything else can't be a dog id, so it gets the same answer as a missing dog.
const MAX_DOG_ID_LENGTH = 64;
// Removing a dog retries when its sessions changed between the first look and the lock (see removeDogOnce).
const MAX_REMOVE_ATTEMPTS = 3;

function isDogId(value: unknown): value is string {
	return typeof value === "string" && value.length > 0 && value.length <= MAX_DOG_ID_LENGTH;
}

/** Sets the flash for My dogs and goes there. Called only after a successful write, outside any try/catch. */
async function flashAndRedirect(kind: DogFlashKind, name: string): Promise<never> {
	(await cookies()).set(DOG_FLASH_COOKIE, encodeDogFlash(kind, name), {
		path: DOG_FLASH_PATH,
		maxAge: DOG_FLASH_MAX_AGE_SECONDS,
		sameSite: "lax",
		secure: process.env.NODE_ENV === "production",
		// Not httpOnly on purpose: DogFlash deletes it in the browser once shown, so a refresh doesn't repeat it. It holds
		// only a name this owner typed.
		httpOnly: false,
	});
	revalidatePath(DOGS_PATH);
	// Removing a dog changes bookings and spots, so My bookings and the timetable re-render too.
	revalidatePath(ACCOUNT_PATH);
	revalidatePath(TIMETABLE_PATH);
	redirect(DOGS_PATH);
}

export async function createDog(_prev: DogFormResponse | undefined, formData: FormData): Promise<DogFormResponse> {
	const session = await requireOwner();
	if (isDalError(session)) return session;
	const { demoSessionId, id: ownerUserId } = session.user;

	const parsed = dogFormSchema.safeParse(readDogFormData(formData));
	if (!parsed.success) {
		log.warn("Rejected dog, invalid fields", { userId: ownerUserId });
		return errForm(DOG_FORM_INVALID_MESSAGE, parsed.error, "VALIDATION");
	}

	let dogId: string | null;
	try {
		dogId = await prisma.$transaction(async (tx) => {
			// One owner's adds run one at a time, so the count and the insert can't interleave (standards §5): two quick
			// submits at 9 dogs end with 10. The lock is released when the transaction ends.
			await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`dogs:${ownerUserId}`}))`;
			const live = await tx.dog.count({ where: { demoSessionId, ownerUserId, removedAt: null } });
			if (live >= MAX_DOGS) return null;
			const dog = await tx.dog.create({ data: { ...parsed.data, demoSessionId, ownerUserId }, select: { id: true } });
			return dog.id;
		});
	} catch (error) {
		log.error("Failed to add a dog", { userId: ownerUserId }, toError(error));
		return err(DOG_SAVE_FAILED_MESSAGE, "SERVER");
	}
	if (!dogId) {
		log.warn("Refused dog, owner at the cap", { userId: ownerUserId });
		return err(DOG_CAP_MESSAGE, "CONFLICT");
	}

	log.info("Added a dog", { userId: ownerUserId, dogId });
	return flashAndRedirect("added", parsed.data.name);
}

export async function updateDog(dogId: string, _prev: DogFormResponse | undefined, formData: FormData): Promise<DogFormResponse> {
	const session = await requireOwner();
	if (isDalError(session)) return session;
	const { demoSessionId, id: ownerUserId } = session.user;
	if (!isDogId(dogId)) {
		log.warn("Refused dog update, not a dog id", { userId: ownerUserId });
		return err(DOG_GONE_MESSAGE, "NOT_FOUND");
	}

	const parsed = dogFormSchema.safeParse(readDogFormData(formData));
	if (!parsed.success) {
		log.warn("Rejected dog update, invalid fields", { userId: ownerUserId, dogId });
		return errForm(DOG_FORM_INVALID_MESSAGE, parsed.error, "VALIDATION");
	}

	let name: string;
	try {
		// The scope is in the write itself, so a dog removed in another tab, another owner's or a made-up id all fail here.
		const dog = await prisma.dog.update({
			where: { id: dogId, demoSessionId, ownerUserId, removedAt: null },
			data: parsed.data,
			select: { name: true },
		});
		name = dog.name;
	} catch (error) {
		if (isPrismaError(error, "P2025")) {
			log.warn("Refused dog update, not on this account", { userId: ownerUserId, dogId });
			return err(DOG_GONE_MESSAGE, "NOT_FOUND");
		}
		log.error("Failed to update a dog", { userId: ownerUserId, dogId }, toError(error));
		return err(DOG_SAVE_FAILED_MESSAGE, "SERVER");
	}

	log.info("Updated a dog", { userId: ownerUserId, dogId });
	return flashAndRedirect("updated", name);
}

type RemoveScope = { demoSessionId: string; ownerUserId: string; dogId: string };
type RemoveOutcome = { kind: "removed"; name: string } | { kind: "gone" } | { kind: "retry" };
type RemoveAttempt = { outcome: RemoveOutcome; events: WaitlistEvents };
type RemoveDb = Pick<typeof prisma, "$queryRaw" | "classSession" | "waitlistEntry" | "bookingDog" | "booking" | "dog">;

/** The dog's upcoming sessions, booked or waitlisted: the ones its removal frees a spot or a place in. */
async function sessionsWithDog(tx: Pick<typeof prisma, "classSession">, scope: RemoveScope & { now: Date }): Promise<string[]> {
	const dog = { dogId: scope.dogId, dog: { ownerUserId: scope.ownerUserId } };
	const rows = await tx.classSession.findMany({
		where: {
			demoSessionId: scope.demoSessionId,
			startsAt: { gt: scope.now },
			OR: [{ bookingDogs: { some: dog } }, { waitlistEntries: { some: dog } }],
		},
		select: { id: true },
	});
	return rows.map((row) => row.id);
}

/**
 * One attempt at removing the dog, in one transaction. The sessions are found and locked before the dog (the lock order is
 * sessions, then dogs), so the dog is checked again once they are held: if it was booked or joined a waitlist in between,
 * this returns "retry" with nothing written.
 */
async function removeDogOnce(tx: RemoveDb, scope: RemoveScope): Promise<RemoveAttempt> {
	const now = new Date();
	const sessionIds = await sessionsWithDog(tx, { ...scope, now });
	await lockSessions(tx, scope.demoSessionId, sessionIds);
	// Locked, so a booking in another tab either finishes first (and its rows are dropped here) or sees the dog gone.
	await lockOwnerDogs(tx, scope, [scope.dogId]);
	const dog = await tx.dog.findFirst({
		where: { id: scope.dogId, demoSessionId: scope.demoSessionId, ownerUserId: scope.ownerUserId, removedAt: null },
		select: { name: true },
	});
	if (!dog) return { outcome: { kind: "gone" }, events: noWaitlistEvents() };
	const again = await sessionsWithDog(tx, { ...scope, now });
	if (again.some((id) => !sessionIds.includes(id))) return { outcome: { kind: "retry" }, events: noWaitlistEvents() };

	// Its places go first (in started sessions too, or the dog's delete would fail on them).
	await tx.waitlistEntry.deleteMany({ where: { dogId: scope.dogId } });
	const upcoming = await tx.bookingDog.findMany({
		where: { dogId: scope.dogId, classSession: { startsAt: { gt: now } } },
		select: { id: true, bookingId: true },
	});
	// With no upcoming rows there is nothing to delete, so the two deletes are skipped rather than run on an empty list.
	if (upcoming.length > 0) {
		await tx.bookingDog.deleteMany({ where: { id: { in: upcoming.map((row) => row.id) } } });
		// A booking that was only for this dog has nothing left to book.
		await tx.booking.deleteMany({ where: { id: { in: upcoming.map((row) => row.bookingId) }, dogs: { none: {} } } });
	}
	// A spot the dog held or booked passes to the next in line at once.
	const events = await settleSessions(tx, { demoSessionId: scope.demoSessionId, sessionIds, now });
	// Past (started) rows keep pointing at the dog, so it is soft-deleted; with none left it is deleted outright.
	if ((await tx.bookingDog.count({ where: { dogId: scope.dogId } })) > 0) {
		await tx.dog.update({ where: { id: scope.dogId }, data: { removedAt: now } });
	} else {
		await tx.dog.delete({ where: { id: scope.dogId } });
	}
	return { outcome: { kind: "removed", name: dog.name }, events };
}

/** An attempt that finished: removed or gone, not a retry. */
type RemoveResult = { outcome: Exclude<RemoveOutcome, { kind: "retry" }>; events: WaitlistEvents };

function isFinished(attempt: RemoveAttempt): attempt is RemoveResult {
	return attempt.outcome.kind !== "retry";
}

async function removeDogWithRetries(scope: RemoveScope): Promise<RemoveResult> {
	for (let tries = 0; tries < MAX_REMOVE_ATTEMPTS; tries++) {
		const attempt = await prisma.$transaction((tx) => removeDogOnce(tx, scope));
		if (isFinished(attempt)) return attempt;
	}
	throw new Error("The dog's sessions kept changing");
}

export async function removeDog(dogId: string): Promise<ActionResponse> {
	const session = await requireOwner();
	if (isDalError(session)) return session;
	const { demoSessionId, id: ownerUserId } = session.user;
	if (!isDogId(dogId)) {
		log.warn("Refused dog removal, not a dog id", { userId: ownerUserId });
		return err(DOG_GONE_MESSAGE, "NOT_FOUND");
	}

	let attempt: RemoveResult;
	try {
		attempt = await removeDogWithRetries({ demoSessionId, ownerUserId, dogId });
	} catch (error) {
		log.error("Failed to remove a dog", { userId: ownerUserId, dogId }, toError(error));
		return err(DOG_SAVE_FAILED_MESSAGE, "SERVER");
	}
	// After the commit, best effort.
	await sendWaitlistEmails(demoSessionId, attempt.events);
	if (attempt.outcome.kind === "gone") {
		log.warn("Refused dog removal, not on this account", { userId: ownerUserId, dogId });
		return err(DOG_GONE_MESSAGE, "NOT_FOUND");
	}

	log.info("Removed a dog", { userId: ownerUserId, dogId });
	return flashAndRedirect("removed", attempt.outcome.name);
}
