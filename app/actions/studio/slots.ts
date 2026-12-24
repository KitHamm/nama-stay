"use server";

import type { z } from "zod";
import { err, errForm, ok, type ActionResponse } from "@kithamm/action-response";
import { createLogger } from "@kithamm/logger";
import { isDalError, requireAdmin } from "@/lib/dal";
import { isRecordId } from "@/lib/bookings/booking-rules";
import {
	MAX_LIVE_SLOTS,
	MAX_TOTAL_SLOTS,
	SLOT_CAP_MESSAGE,
	SLOT_GONE_MESSAGE,
	SLOT_PAST_MIDNIGHT_MESSAGE,
	SLOT_TOTAL_CAP_MESSAGE,
	STUDIO_FORM_INVALID_MESSAGE,
	STUDIO_SAVE_FAILED_MESSAGE,
	endsByMidnight,
	instructorClashMessage,
	slotAddedMessage,
	slotRemovedMessage,
	slotSavedMessage,
	keptBySlotEdit,
} from "@/lib/admin/studio-rules";
import {
	SLOT_CLASS_INVALID_MESSAGE,
	SLOT_INSTRUCTOR_INVALID_MESSAGE,
	readSlotFormData,
	slotFormSchema,
	type SlotFormResponse,
} from "@/lib/admin/slot-form";
import { type Done, type Refused, fieldRefusal } from "@/lib/admin/studio-outcome";
import { lockStudio, lockUpcomingSlotSessions, revalidateStudio } from "@/lib/admin/studio-locks";
import { uniqueSlug } from "@/lib/admin/slug";
import { prisma } from "@/lib/prisma";
import { toError } from "@/lib/to-error";
import { upcomingOccurrences } from "@/lib/studio/generate-sessions";
import { WEEKDAY_SHORT } from "@/lib/studio/weekdays";

const log = createLogger("slotActions");

// Ids and counts only in logs.

type SlotInput = z.infer<typeof slotFormSchema>;

type Checked = {
	ok: true;
	classType: { id: string; slug: string; durationMinutes: number; capacity: number };
	instructor: { id: string; name: string };
};

/**
 * The checks every slot write shares, run under the studio lock: the class and instructor are live in this demo, the
 * class ends before midnight at this start, and no other live slot of the same instructor has this day and time.
 * `exceptSlotId` is the slot being edited, so it doesn't clash with itself.
 */
async function checkSlot(
	tx: Pick<typeof prisma, "classType" | "instructor" | "weeklySlot">,
	demoSessionId: string,
	data: SlotInput,
	exceptSlotId?: string,
): Promise<Checked | Refused<SlotFormResponse>> {
	const classType = await tx.classType.findFirst({
		where: { id: data.classTypeId, demoSessionId, archivedAt: null },
		select: { id: true, slug: true, durationMinutes: true, capacity: true },
	});
	if (!classType) {
		return { ok: false, reason: "class not live", response: fieldRefusal({ classTypeId: SLOT_CLASS_INVALID_MESSAGE }) };
	}
	const instructor = await tx.instructor.findFirst({
		where: { id: data.instructorId, demoSessionId },
		select: { id: true, name: true },
	});
	if (!instructor) {
		return { ok: false, reason: "instructor not found", response: fieldRefusal({ instructorId: SLOT_INSTRUCTOR_INVALID_MESSAGE }) };
	}
	if (!endsByMidnight(data.startTime, classType.durationMinutes)) {
		return { ok: false, reason: "past midnight", response: fieldRefusal({ startTime: SLOT_PAST_MIDNIGHT_MESSAGE }) };
	}
	const clash = await tx.weeklySlot.findFirst({
		where: {
			demoSessionId,
			archivedAt: null,
			instructorId: instructor.id,
			weekday: data.weekday,
			startTime: data.startTime,
			...(exceptSlotId ? { id: { not: exceptSlotId } } : {}),
		},
		select: { id: true },
	});
	if (clash) {
		return {
			ok: false,
			reason: "instructor clash",
			response: fieldRefusal({ startTime: instructorClashMessage(instructor.name, data.weekday, data.startTime) }),
		};
	}
	return { ok: true, classType, instructor };
}

export async function createSlot(_prev: SlotFormResponse | undefined, formData: FormData): Promise<SlotFormResponse> {
	const admin = await requireAdmin();
	if (isDalError(admin)) return admin;
	const { demoSessionId, id: userId } = admin.user;

	const parsed = slotFormSchema.safeParse(readSlotFormData(formData));
	if (!parsed.success) {
		log.warn("Rejected slot, invalid fields", { userId });
		return errForm(STUDIO_FORM_INVALID_MESSAGE, parsed.error, "VALIDATION");
	}
	const data = parsed.data;
	const now = new Date();

	let outcome: Done<"slotId"> | Refused<SlotFormResponse>;
	try {
		outcome = await prisma.$transaction(async (tx): Promise<Done<"slotId"> | Refused<SlotFormResponse>> => {
			await lockStudio(tx, demoSessionId);
			const live = await tx.weeklySlot.count({ where: { demoSessionId, archivedAt: null } });
			if (live >= MAX_LIVE_SLOTS) return { ok: false, reason: "cap", response: err(SLOT_CAP_MESSAGE, "CONFLICT") };
			const total = await tx.weeklySlot.count({ where: { demoSessionId } });
			if (total >= MAX_TOTAL_SLOTS) return { ok: false, reason: "total cap", response: err(SLOT_TOTAL_CAP_MESSAGE, "CONFLICT") };
			const checked = await checkSlot(tx, demoSessionId, data);
			if (!checked.ok) return checked;
			const { classType, instructor } = checked;
			// The demo's own window: the 28 days from its creation, the same window demo creation filled.
			const { createdAt } = await tx.demoSession.findUniqueOrThrow({ where: { id: demoSessionId }, select: { createdAt: true } });
			// Slugs are unique per demo including archived rows, so they are all read.
			const existing = await tx.weeklySlot.findMany({ where: { demoSessionId }, select: { slug: true } });
			const slug = uniqueSlug(`${WEEKDAY_SHORT[data.weekday]}-${classType.slug}`, new Set(existing.map((row) => row.slug)));
			const slot = await tx.weeklySlot.create({
				data: {
					demoSessionId,
					slug,
					classTypeId: classType.id,
					instructorId: instructor.id,
					weekday: data.weekday,
					startTime: data.startTime,
				},
				select: { id: true },
			});
			const occurrences = upcomingOccurrences(
				{ weekday: data.weekday, startTime: data.startTime, durationMinutes: classType.durationMinutes },
				createdAt,
				now,
			);
			if (occurrences.length > 0) {
				await tx.classSession.createMany({
					data: occurrences.map(({ startsAt, endsAt }) => ({
						demoSessionId,
						weeklySlotId: slot.id,
						classTypeId: classType.id,
						instructorId: instructor.id,
						startsAt,
						endsAt,
						capacity: classType.capacity,
					})),
				});
			}
			return { ok: true, message: slotAddedMessage(occurrences.length), slotId: slot.id };
		});
	} catch (error) {
		log.error("Failed to add a slot", { userId }, toError(error));
		return err(STUDIO_SAVE_FAILED_MESSAGE, "SERVER");
	}

	if (!outcome.ok) {
		log.warn("Refused slot", { userId, reason: outcome.reason });
		return outcome.response;
	}
	log.info("Added slot", { userId, slotId: outcome.slotId });
	revalidateStudio();
	return ok(outcome.message);
}

export async function updateSlot(slotId: string, _prev: SlotFormResponse | undefined, formData: FormData): Promise<SlotFormResponse> {
	const admin = await requireAdmin();
	if (isDalError(admin)) return admin;
	const { demoSessionId, id: userId } = admin.user;
	if (!isRecordId(slotId)) return err(SLOT_GONE_MESSAGE, "NOT_FOUND");

	const parsed = slotFormSchema.safeParse(readSlotFormData(formData));
	if (!parsed.success) {
		log.warn("Rejected slot edit, invalid fields", { userId, slotId });
		return errForm(STUDIO_FORM_INVALID_MESSAGE, parsed.error, "VALIDATION");
	}
	const data = parsed.data;
	// Taken before the transaction, so the sessions regenerated are those after the same moment the locks are taken at.
	const now = new Date();

	let outcome: Done<"slotId"> | Refused<SlotFormResponse>;
	try {
		outcome = await prisma.$transaction(async (tx): Promise<Done<"slotId"> | Refused<SlotFormResponse>> => {
			await lockStudio(tx, demoSessionId);
			const current = await tx.weeklySlot.findFirst({ where: { id: slotId, demoSessionId, archivedAt: null }, select: { id: true } });
			if (!current) return { ok: false, reason: "gone", response: err(SLOT_GONE_MESSAGE, "NOT_FOUND") };
			const checked = await checkSlot(tx, demoSessionId, data, slotId);
			if (!checked.ok) return checked;
			const { classType, instructor } = checked;
			const { createdAt } = await tx.demoSession.findUniqueOrThrow({ where: { id: demoSessionId }, select: { createdAt: true } });

			await lockUpcomingSlotSessions(tx, demoSessionId, slotId, now);
			const upcoming = await tx.classSession.findMany({
				where: { demoSessionId, weeklySlotId: slotId, startsAt: { gt: now } },
				orderBy: [{ startsAt: "asc" }, { id: "asc" }],
				select: { id: true, startsAt: true, cancelledAt: true, _count: { select: { bookingDogs: true, waitlistEntries: true } } },
			});
			// A cancelled session is kept as a booked one is, or this edit would bring it back. Only running ones count as "booked".
			const kept = upcoming.filter(keptBySlotEdit);
			const bookedKept = kept.filter((session) => session.cancelledAt === null).length;
			const replaceableIds = upcoming.filter((session) => !keptBySlotEdit(session)).map((session) => session.id);
			// Replaceable sessions have no Booking rows, so nothing references them.
			if (replaceableIds.length > 0) await tx.classSession.deleteMany({ where: { id: { in: replaceableIds } } });
			await tx.weeklySlot.update({
				where: { id: slotId },
				data: {
					weekday: data.weekday,
					startTime: data.startTime,
					classTypeId: classType.id,
					instructorId: instructor.id,
				},
			});
			// A booked or cancelled session keeps its snapshot and stays linked to the slot. An occurrence at the same start would
			// break the (weeklySlotId, startsAt) unique and duplicate it, so it is skipped.
			const keptStarts = new Set(kept.map((session) => session.startsAt.getTime()));
			const occurrences = upcomingOccurrences(
				{ weekday: data.weekday, startTime: data.startTime, durationMinutes: classType.durationMinutes },
				createdAt,
				now,
			).filter((occurrence) => !keptStarts.has(occurrence.startsAt.getTime()));
			if (occurrences.length > 0) {
				await tx.classSession.createMany({
					data: occurrences.map(({ startsAt, endsAt }) => ({
						demoSessionId,
						weeklySlotId: slotId,
						classTypeId: classType.id,
						instructorId: instructor.id,
						startsAt,
						endsAt,
						capacity: classType.capacity,
					})),
				});
			}
			return { ok: true, message: slotSavedMessage(occurrences.length, bookedKept), slotId };
		});
	} catch (error) {
		log.error("Failed to save a slot", { userId, slotId }, toError(error));
		return err(STUDIO_SAVE_FAILED_MESSAGE, "SERVER");
	}

	if (!outcome.ok) {
		log.warn("Refused slot edit", { userId, slotId, reason: outcome.reason });
		return outcome.response;
	}
	log.info("Saved slot", { userId, slotId });
	revalidateStudio();
	return ok(outcome.message);
}

export async function removeSlot(slotId: string): Promise<ActionResponse> {
	const admin = await requireAdmin();
	if (isDalError(admin)) return admin;
	const { demoSessionId, id: userId } = admin.user;
	if (!isRecordId(slotId)) return err(SLOT_GONE_MESSAGE, "NOT_FOUND");
	const now = new Date();

	let outcome: Done<"slotId"> | Refused<ActionResponse>;
	try {
		outcome = await prisma.$transaction(async (tx): Promise<Done<"slotId"> | Refused<ActionResponse>> => {
			await lockStudio(tx, demoSessionId);
			const current = await tx.weeklySlot.findFirst({ where: { id: slotId, demoSessionId, archivedAt: null }, select: { id: true } });
			if (!current) return { ok: false, reason: "gone", response: err(SLOT_GONE_MESSAGE, "NOT_FOUND") };

			await lockUpcomingSlotSessions(tx, demoSessionId, slotId, now);
			const upcoming = await tx.classSession.findMany({
				where: { demoSessionId, weeklySlotId: slotId, startsAt: { gt: now } },
				select: { id: true, cancelledAt: true, _count: { select: { bookingDogs: true, waitlistEntries: true } } },
			});
			const replaceableIds = upcoming.filter((session) => !keptBySlotEdit(session)).map((session) => session.id);
			const bookedKept = upcoming.filter((session) => keptBySlotEdit(session) && session.cancelledAt === null).length;
			if (replaceableIds.length > 0) await tx.classSession.deleteMany({ where: { id: { in: replaceableIds } } });
			// Booked and past sessions keep the slot's class, so the row is archived rather than deleted.
			const remaining = await tx.classSession.count({ where: { weeklySlotId: slotId } });
			if (remaining > 0) {
				await tx.weeklySlot.update({ where: { id: slotId }, data: { archivedAt: now } });
			} else {
				await tx.weeklySlot.delete({ where: { id: slotId } });
			}
			return { ok: true, message: slotRemovedMessage(bookedKept), slotId };
		});
	} catch (error) {
		log.error("Failed to remove a slot", { userId, slotId }, toError(error));
		return err(STUDIO_SAVE_FAILED_MESSAGE, "SERVER");
	}

	if (!outcome.ok) {
		log.warn("Refused slot removal", { userId, slotId, reason: outcome.reason });
		return outcome.response;
	}
	log.info("Removed slot", { userId, slotId });
	revalidateStudio();
	return ok(outcome.message);
}
