"use server";

import { err, errForm, ok, type ActionResponse } from "@kithamm/action-response";
import { createLogger } from "@kithamm/logger";
import { isDalError, requireAdmin } from "@/lib/dal";
import { isRecordId } from "@/lib/bookings/booking-rules";
import {
	CLASS_TYPE_ADDED_MESSAGE,
	CLASS_TYPE_CAP_MESSAGE,
	CLASS_TYPE_GONE_MESSAGE,
	CLASS_TYPE_IN_USE_MESSAGE,
	CLASS_TYPE_SAVED_MESSAGE,
	CLASS_TYPE_TOTAL_CAP_MESSAGE,
	MAX_LIVE_CLASS_TYPES,
	MAX_TOTAL_CLASS_TYPES,
	NEW_CLASS_IMAGE,
	STUDIO_FORM_INVALID_MESSAGE,
	STUDIO_SAVE_FAILED_MESSAGE,
	capacityBelowBookedMessage,
	classTypeRemovedMessage,
	duplicateClassNameMessage,
	durationPastMidnightMessage,
	endsByMidnight,
} from "@/lib/admin/studio-rules";
import {
	classTypeFormSchema,
	readClassTypeFormData,
	type ClassTypeFormFields,
	type ClassTypeFormResponse,
} from "@/lib/admin/class-type-form";
import { lockStudio, lockUpcomingClassSessions, revalidateStudio } from "@/lib/admin/studio-locks";
import { slugify, uniqueSlug } from "@/lib/admin/slug";
import { prisma } from "@/lib/prisma";
import { toError } from "@/lib/to-error";
import { compareSlots } from "@/lib/studio/weekdays";

const log = createLogger("classTypeActions");

// Ids and counts only in logs: a class type's name and text are typed by the admin.

/** A transaction's answer: the write happened, or it was refused for a reason (logged, never shown raw). */
type Done = { ok: true; message: string; classTypeId: string };
type Refused<R> = { ok: false; reason: string; response: R };

function fieldRefusal(fields: ClassTypeFormFields): ClassTypeFormResponse {
	return { ok: false, message: STUDIO_FORM_INVALID_MESSAGE, fields, code: "CONFLICT" };
}

/** Shared by create and update: a live class type with this name, other than `exceptId`, in the demo. */
async function nameTaken(tx: Pick<typeof prisma, "classType">, demoSessionId: string, name: string, exceptId?: string): Promise<boolean> {
	const row = await tx.classType.findFirst({
		where: {
			demoSessionId,
			archivedAt: null,
			name: { equals: name, mode: "insensitive" },
			...(exceptId ? { id: { not: exceptId } } : {}),
		},
		select: { id: true },
	});
	return row !== null;
}

export async function createClassType(_prev: ClassTypeFormResponse | undefined, formData: FormData): Promise<ClassTypeFormResponse> {
	const admin = await requireAdmin();
	if (isDalError(admin)) return admin;
	const { demoSessionId, id: userId } = admin.user;

	const parsed = classTypeFormSchema.safeParse(readClassTypeFormData(formData));
	if (!parsed.success) {
		log.warn("Rejected class type, invalid fields", { userId });
		return errForm(STUDIO_FORM_INVALID_MESSAGE, parsed.error, "VALIDATION");
	}
	const data = parsed.data;

	let outcome: Done | Refused<ClassTypeFormResponse>;
	try {
		outcome = await prisma.$transaction(async (tx): Promise<Done | Refused<ClassTypeFormResponse>> => {
			await lockStudio(tx, demoSessionId);
			const live = await tx.classType.count({ where: { demoSessionId, archivedAt: null } });
			if (live >= MAX_LIVE_CLASS_TYPES) return { ok: false, reason: "cap", response: err(CLASS_TYPE_CAP_MESSAGE, "CONFLICT") };
			const total = await tx.classType.count({ where: { demoSessionId } });
			if (total >= MAX_TOTAL_CLASS_TYPES) {
				return { ok: false, reason: "total cap", response: err(CLASS_TYPE_TOTAL_CAP_MESSAGE, "CONFLICT") };
			}
			// Also catches a double submit: the second request finds the first one's row under the lock.
			if (await nameTaken(tx, demoSessionId, data.name)) {
				return { ok: false, reason: "duplicate name", response: fieldRefusal({ name: duplicateClassNameMessage(data.name) }) };
			}
			// Slugs are unique per demo including archived rows, so they are all read.
			const existing = await tx.classType.findMany({ where: { demoSessionId }, select: { slug: true, position: true } });
			const slug = uniqueSlug(slugify(data.name, "class"), new Set(existing.map((row) => row.slug)));
			const position = existing.reduce((highest, row) => Math.max(highest, row.position), -1) + 1;
			const created = await tx.classType.create({ data: { ...data, ...NEW_CLASS_IMAGE, slug, position, demoSessionId } });
			return { ok: true, message: CLASS_TYPE_ADDED_MESSAGE, classTypeId: created.id };
		});
	} catch (error) {
		log.error("Failed to add a class type", { userId }, toError(error));
		return err(STUDIO_SAVE_FAILED_MESSAGE, "SERVER");
	}

	if (!outcome.ok) {
		log.warn("Refused class type", { userId, reason: outcome.reason });
		return outcome.response;
	}
	log.info("Added class type", { userId, classTypeId: outcome.classTypeId });
	revalidateStudio();
	return ok(outcome.message);
}

export async function updateClassType(
	classTypeId: string,
	_prev: ClassTypeFormResponse | undefined,
	formData: FormData,
): Promise<ClassTypeFormResponse> {
	const admin = await requireAdmin();
	if (isDalError(admin)) return admin;
	const { demoSessionId, id: userId } = admin.user;
	if (!isRecordId(classTypeId)) return err(CLASS_TYPE_GONE_MESSAGE, "NOT_FOUND");

	const parsed = classTypeFormSchema.safeParse(readClassTypeFormData(formData));
	if (!parsed.success) {
		log.warn("Rejected class type edit, invalid fields", { userId, classTypeId });
		return errForm(STUDIO_FORM_INVALID_MESSAGE, parsed.error, "VALIDATION");
	}
	const data = parsed.data;
	// Taken before the transaction, so the upcoming sessions are those after the same moment the locks are taken at.
	const now = new Date();

	let outcome: Done | Refused<ClassTypeFormResponse>;
	try {
		outcome = await prisma.$transaction(async (tx): Promise<Done | Refused<ClassTypeFormResponse>> => {
			await lockStudio(tx, demoSessionId);
			const current = await tx.classType.findFirst({
				where: { id: classTypeId, demoSessionId, archivedAt: null },
				select: { id: true, durationMinutes: true },
			});
			if (!current) return { ok: false, reason: "gone", response: err(CLASS_TYPE_GONE_MESSAGE, "NOT_FOUND") };
			if (await nameTaken(tx, demoSessionId, data.name, classTypeId)) {
				return { ok: false, reason: "duplicate name", response: fieldRefusal({ name: duplicateClassNameMessage(data.name) }) };
			}
			// A new duration must still let every live slot of this class end before midnight.
			const slots = await tx.weeklySlot.findMany({
				where: { demoSessionId, classTypeId, archivedAt: null },
				select: { weekday: true, startTime: true },
			});
			const pastMidnight = slots.sort(compareSlots).find((slot) => !endsByMidnight(slot.startTime, data.durationMinutes));
			if (pastMidnight) {
				return {
					ok: false,
					reason: "past midnight",
					response: fieldRefusal({ durationMinutes: durationPastMidnightMessage(pastMidnight.weekday, pastMidnight.startTime) }),
				};
			}
			await lockUpcomingClassSessions(tx, demoSessionId, classTypeId, now);
			const upcoming = await tx.classSession.findMany({
				where: { demoSessionId, classTypeId, startsAt: { gt: now } },
				orderBy: [{ startsAt: "asc" }, { id: "asc" }],
				select: { id: true, startsAt: true, _count: { select: { bookingDogs: true } } },
			});
			// The session with the most dogs; the earliest on a tie, since upcoming is in time order and only a larger count replaces it.
			const mostBooked = upcoming.reduce<(typeof upcoming)[number] | undefined>(
				(best, session) => (!best || session._count.bookingDogs > best._count.bookingDogs ? session : best),
				undefined,
			);
			if (mostBooked && mostBooked._count.bookingDogs > data.capacity) {
				return {
					ok: false,
					reason: "capacity below booked",
					response: fieldRefusal({ capacity: capacityBelowBookedMessage(mostBooked.startsAt, mostBooked._count.bookingDogs) }),
				};
			}
			await tx.classType.update({ where: { id: classTypeId }, data });
			if (upcoming.length > 0) {
				// Capacity reaches every upcoming session, booked or not.
				await tx.classSession.updateMany({
					where: { id: { in: upcoming.map((session) => session.id) } },
					data: { capacity: data.capacity },
				});
			}
			if (current.durationMinutes !== data.durationMinutes) {
				// Prisma's updateMany can't compute from another column. @updatedAt isn't set by raw SQL, so it is set here.
				// The ::int cast gives make_interval the int argument it takes.
				const unbookedIds = upcoming.filter((session) => session._count.bookingDogs === 0).map((session) => session.id);
				if (unbookedIds.length > 0) {
					await tx.$executeRaw`UPDATE "ClassSession" SET "endsAt" = "startsAt" + make_interval(mins => ${data.durationMinutes}::int), "updatedAt" = NOW() WHERE id = ANY(${unbookedIds})`;
				}
			}
			return { ok: true, message: CLASS_TYPE_SAVED_MESSAGE, classTypeId };
		});
	} catch (error) {
		log.error("Failed to save a class type", { userId, classTypeId }, toError(error));
		return err(STUDIO_SAVE_FAILED_MESSAGE, "SERVER");
	}

	if (!outcome.ok) {
		log.warn("Refused class type edit", { userId, classTypeId, reason: outcome.reason });
		return outcome.response;
	}
	log.info("Saved class type", { userId, classTypeId });
	revalidateStudio();
	return ok(outcome.message);
}

export async function removeClassType(classTypeId: string): Promise<ActionResponse> {
	const admin = await requireAdmin();
	if (isDalError(admin)) return admin;
	const { demoSessionId, id: userId } = admin.user;
	if (!isRecordId(classTypeId)) return err(CLASS_TYPE_GONE_MESSAGE, "NOT_FOUND");
	const now = new Date();

	let outcome: Done | Refused<ActionResponse>;
	try {
		outcome = await prisma.$transaction(async (tx): Promise<Done | Refused<ActionResponse>> => {
			await lockStudio(tx, demoSessionId);
			const current = await tx.classType.findFirst({
				where: { id: classTypeId, demoSessionId, archivedAt: null },
				select: { id: true, name: true },
			});
			if (!current) return { ok: false, reason: "gone", response: err(CLASS_TYPE_GONE_MESSAGE, "NOT_FOUND") };
			const liveSlots = await tx.weeklySlot.count({ where: { demoSessionId, classTypeId, archivedAt: null } });
			if (liveSlots > 0) return { ok: false, reason: "in use", response: err(CLASS_TYPE_IN_USE_MESSAGE, "CONFLICT") };
			const sessionsKept = await tx.classSession.count({ where: { classTypeId } });
			const slotsKept = await tx.weeklySlot.count({ where: { classTypeId } });
			// Deleting a row that sessions reference would fail (NO ACTION), and archiving keeps the kept sessions' class.
			if (sessionsKept > 0 || slotsKept > 0) {
				await tx.classType.update({ where: { id: classTypeId }, data: { archivedAt: now } });
			} else {
				await tx.classType.delete({ where: { id: classTypeId } });
			}
			return { ok: true, message: classTypeRemovedMessage(current.name), classTypeId };
		});
	} catch (error) {
		log.error("Failed to remove a class type", { userId, classTypeId }, toError(error));
		return err(STUDIO_SAVE_FAILED_MESSAGE, "SERVER");
	}

	if (!outcome.ok) {
		log.warn("Refused class type removal", { userId, classTypeId, reason: outcome.reason });
		return outcome.response;
	}
	log.info("Removed class type", { userId, classTypeId });
	revalidateStudio();
	return ok(outcome.message);
}
