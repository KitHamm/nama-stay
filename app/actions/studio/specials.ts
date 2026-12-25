"use server";

import { revalidatePath } from "next/cache";
import { err, errForm, ok, type ActionResponse, type ResponseError } from "@kithamm/action-response";
import { createLogger } from "@kithamm/logger";
import type { z } from "zod";
import { isDalError, requireAdmin } from "@/lib/dal";
import { isRecordId } from "@/lib/bookings/booking-rules";
import { ACCOUNT_PATH } from "@/lib/bookings/flash";
import { bookSessionPath } from "@/lib/bookings/links";
import { lockSessions } from "@/lib/bookings/session-locks";
import { adminSessionPath } from "@/lib/admin/paths";
import { readSpecialFormData, specialFormSchema, specialTextSchema, type SpecialFormResponse } from "@/lib/admin/special-form";
import {
	countsAsBooked,
	endsByMidnight,
	MAX_UPCOMING_SPECIALS,
	SPECIAL_ADDED_MESSAGE,
	SPECIAL_BOOKED_MESSAGE,
	SPECIAL_BOOKED_REMOVE_MESSAGE,
	SPECIAL_CANCELLED_MESSAGE,
	SPECIAL_CAP_MESSAGE,
	SPECIAL_GONE_MESSAGE,
	SPECIAL_PAST_MESSAGE,
	SPECIAL_PAST_MIDNIGHT_MESSAGE,
	SPECIAL_SAVED_MESSAGE,
	SPECIAL_STARTED_MESSAGE,
	STUDIO_FORM_INVALID_MESSAGE,
	STUDIO_SAVE_FAILED_MESSAGE,
	specialClashMessage,
	specialRemovedMessage,
	specialWindowMessage,
} from "@/lib/admin/studio-rules";
import { SLOT_CLASS_INVALID_MESSAGE, SLOT_INSTRUCTOR_INVALID_MESSAGE } from "@/lib/admin/slot-form";
import { fieldRefusal, type Done, type Refused } from "@/lib/admin/studio-outcome";
import { lockStudio, revalidateStudio } from "@/lib/admin/studio-locks";
import { londonWallClockToUtc } from "@/lib/dates/london-time";
import { prisma } from "@/lib/prisma";
import { sessionWindowEnd } from "@/lib/studio/generate-sessions";
import { sessionName } from "@/lib/studio/session-name";
import { toError } from "@/lib/to-error";

const log = createLogger("studioSpecialActions");

type SpecialDb = Pick<typeof prisma, "$executeRaw" | "$queryRaw" | "classType" | "instructor" | "demoSession" | "classSession">;
type SpecialInput = z.infer<typeof specialFormSchema>;

/** The start and end the form asks for. */
function timesOf(data: SpecialInput): { startsAt: Date; endsAt: Date } {
	const startsAt = londonWallClockToUtc(data.date, data.startTime);
	return { startsAt, endsAt: new Date(startsAt.getTime() + data.durationMinutes * 60_000) };
}

/**
 * Locks a special and reads it: the studio lock, then the row lock booking takes, so a booking made just before counts. A weekly
 * session's id, another demo's and a made-up one are all "gone". `now` is read after the locks.
 */
async function lockSpecial(db: SpecialDb, demoSessionId: string, sessionId: string) {
	await lockStudio(db, demoSessionId);
	await lockSessions(db, demoSessionId, [sessionId]);
	const now = new Date();
	const special = await db.classSession.findFirst({
		where: { id: sessionId, demoSessionId, weeklySlotId: null },
		select: {
			title: true,
			startsAt: true,
			endsAt: true,
			capacity: true,
			classTypeId: true,
			instructorId: true,
			cancelledAt: true,
			_count: { select: { bookingDogs: true, waitlistEntries: true } },
		},
	});
	const refuse = (reason: string, response: ResponseError): Refused<ResponseError> => ({ ok: false, reason, response });
	if (!special) return refuse("gone", err(SPECIAL_GONE_MESSAGE, "NOT_FOUND"));
	if (special.cancelledAt) return refuse("cancelled", err(SPECIAL_CANCELLED_MESSAGE, "CONFLICT"));
	if (special.startsAt.getTime() <= now.getTime()) return refuse("started", err(SPECIAL_STARTED_MESSAGE, "CONFLICT"));
	return { ok: true as const, special, now };
}

type SpecialWrite = {
	title: string;
	note: string | null;
	classTypeId: string;
	instructorId: string;
	startsAt: Date;
	endsAt: Date;
	capacity: number;
};

/**
 * The checks every special write shares, run under the studio lock: the class and instructor are live in this demo, the session
 * ends by midnight, it starts in the future and inside the demo's window, and its instructor has no clash. `exceptSessionId` is
 * the special being edited, so it doesn't clash with itself.
 */
async function checkSpecial(
	db: SpecialDb,
	demoSessionId: string,
	data: SpecialInput,
	now: Date,
	exceptSessionId?: string,
): Promise<{ ok: true; write: SpecialWrite } | Refused<SpecialFormResponse>> {
	const classType = await db.classType.findFirst({
		where: { id: data.classTypeId, demoSessionId, archivedAt: null },
		select: { id: true },
	});
	if (!classType) {
		return { ok: false, reason: "class not live", response: fieldRefusal({ classTypeId: SLOT_CLASS_INVALID_MESSAGE }) };
	}
	const instructor = await db.instructor.findFirst({
		where: { id: data.instructorId, demoSessionId },
		select: { id: true, name: true },
	});
	if (!instructor) {
		return { ok: false, reason: "instructor not found", response: fieldRefusal({ instructorId: SLOT_INSTRUCTOR_INVALID_MESSAGE }) };
	}
	if (!endsByMidnight(data.startTime, data.durationMinutes)) {
		return { ok: false, reason: "past midnight", response: fieldRefusal({ startTime: SPECIAL_PAST_MIDNIGHT_MESSAGE }) };
	}
	const { startsAt, endsAt } = timesOf(data);
	if (startsAt.getTime() <= now.getTime()) {
		return { ok: false, reason: "past", response: fieldRefusal({ date: SPECIAL_PAST_MESSAGE }) };
	}
	// The demo's own window, the 28 days from its creation that the weekly sessions fill.
	const { createdAt } = await db.demoSession.findUniqueOrThrow({ where: { id: demoSessionId }, select: { createdAt: true } });
	const windowEnd = sessionWindowEnd(createdAt);
	if (startsAt.getTime() > windowEnd.getTime()) {
		return { ok: false, reason: "outside window", response: fieldRefusal({ date: specialWindowMessage(windowEnd) }) };
	}
	// Any overlap with a session the instructor is running, weekly or special. Strict on both sides, so sessions may touch.
	const clash = await db.classSession.findFirst({
		where: {
			demoSessionId,
			instructorId: instructor.id,
			cancelledAt: null,
			startsAt: { lt: endsAt },
			endsAt: { gt: startsAt },
			...(exceptSessionId ? { id: { not: exceptSessionId } } : {}),
		},
		orderBy: [{ startsAt: "asc" }, { id: "asc" }],
		select: { title: true, startsAt: true, endsAt: true, classType: { select: { name: true } } },
	});
	if (clash) {
		return {
			ok: false,
			reason: "instructor clash",
			response: fieldRefusal({
				startTime: specialClashMessage(instructor.name, sessionName(clash), clash.startsAt, clash.endsAt),
			}),
		};
	}
	return {
		ok: true,
		write: {
			title: data.title,
			note: data.note,
			classTypeId: classType.id,
			instructorId: instructor.id,
			startsAt,
			endsAt,
			capacity: data.capacity,
		},
	};
}

export async function createSpecial(_prev: SpecialFormResponse | undefined, formData: FormData): Promise<SpecialFormResponse> {
	const admin = await requireAdmin();
	if (isDalError(admin)) return admin;
	const { demoSessionId, id: userId } = admin.user;

	const parsed = specialFormSchema.safeParse(readSpecialFormData(formData));
	if (!parsed.success) {
		log.warn("Rejected special, invalid fields", { userId });
		return errForm(STUDIO_FORM_INVALID_MESSAGE, parsed.error, "VALIDATION");
	}
	const data = parsed.data;

	let outcome: Done<"sessionId"> | Refused<SpecialFormResponse>;
	try {
		outcome = await prisma.$transaction(async (tx): Promise<Done<"sessionId"> | Refused<SpecialFormResponse>> => {
			await lockStudio(tx, demoSessionId);
			const now = new Date();
			const upcoming = await tx.classSession.count({
				where: { demoSessionId, weeklySlotId: null, cancelledAt: null, startsAt: { gt: now } },
			});
			if (upcoming >= MAX_UPCOMING_SPECIALS) return { ok: false, reason: "cap", response: err(SPECIAL_CAP_MESSAGE, "CONFLICT") };
			const checked = await checkSpecial(tx, demoSessionId, data, now);
			if (!checked.ok) return checked;
			const created = await tx.classSession.create({ data: { demoSessionId, ...checked.write }, select: { id: true } });
			return { ok: true, message: SPECIAL_ADDED_MESSAGE, sessionId: created.id };
		});
	} catch (error) {
		log.error("Failed to add a special", { userId }, toError(error));
		return err(STUDIO_SAVE_FAILED_MESSAGE, "SERVER");
	}

	if (!outcome.ok) {
		log.warn("Refused special", { userId, reason: outcome.reason });
		return outcome.response;
	}
	log.info("Added special", { userId, sessionId: outcome.sessionId });
	revalidateStudio();
	return ok(outcome.message);
}

export async function updateSpecial(
	sessionId: string,
	_prev: SpecialFormResponse | undefined,
	formData: FormData,
): Promise<SpecialFormResponse> {
	const admin = await requireAdmin();
	if (isDalError(admin)) return admin;
	const { demoSessionId, id: userId } = admin.user;
	if (!isRecordId(sessionId)) return err(SPECIAL_GONE_MESSAGE, "NOT_FOUND");

	const parsed = specialFormSchema.safeParse(readSpecialFormData(formData));
	if (!parsed.success) {
		log.warn("Rejected special change, invalid fields", { userId, sessionId });
		return errForm(STUDIO_FORM_INVALID_MESSAGE, parsed.error, "VALIDATION");
	}
	const data = parsed.data;

	let outcome: Done<"sessionId"> | Refused<SpecialFormResponse>;
	try {
		outcome = await prisma.$transaction(async (tx): Promise<Done<"sessionId"> | Refused<SpecialFormResponse>> => {
			const locked = await lockSpecial(tx, demoSessionId, sessionId);
			if (!locked.ok) return locked;
			const { special, now } = locked;
			if (countsAsBooked(special._count)) {
				// Once a dog is in, the time, class, instructor and capacity are fixed: a changed one is refused, not saved.
				const { startsAt, endsAt } = timesOf(data);
				const changed =
					startsAt.getTime() !== special.startsAt.getTime() ||
					endsAt.getTime() !== special.endsAt.getTime() ||
					data.classTypeId !== special.classTypeId ||
					data.instructorId !== special.instructorId ||
					data.capacity !== special.capacity;
				if (changed) return { ok: false, reason: "booked", response: err(SPECIAL_BOOKED_MESSAGE, "CONFLICT") };
				await tx.classSession.update({ where: { id: sessionId }, data: { title: data.title, note: data.note } });
			} else {
				const checked = await checkSpecial(tx, demoSessionId, data, now, sessionId);
				if (!checked.ok) return checked;
				await tx.classSession.update({ where: { id: sessionId }, data: checked.write });
			}
			return { ok: true, message: SPECIAL_SAVED_MESSAGE, sessionId };
		});
	} catch (error) {
		log.error("Failed to save a special", { userId, sessionId }, toError(error));
		return err(STUDIO_SAVE_FAILED_MESSAGE, "SERVER");
	}

	if (!outcome.ok) {
		log.warn("Refused special change", { userId, sessionId, reason: outcome.reason });
		// The list the admin acted on is out of date: refresh it, so a special that is gone, started or cancelled leaves it and an
		// open form for one that is now booked switches to title and note only.
		revalidateStudio();
		return outcome.response;
	}
	log.info("Saved special", { userId, sessionId });
	revalidateStudio();
	revalidatePath(ACCOUNT_PATH);
	revalidatePath(adminSessionPath(sessionId));
	revalidatePath(bookSessionPath(sessionId));
	return ok(outcome.message);
}

/** Title and note only: allowed whether or not a dog is booked. */
export async function updateSpecialText(
	sessionId: string,
	_prev: SpecialFormResponse | undefined,
	formData: FormData,
): Promise<SpecialFormResponse> {
	const admin = await requireAdmin();
	if (isDalError(admin)) return admin;
	const { demoSessionId, id: userId } = admin.user;
	if (!isRecordId(sessionId)) return err(SPECIAL_GONE_MESSAGE, "NOT_FOUND");

	const parsed = specialTextSchema.safeParse({ title: formData.get("title"), note: formData.get("note") ?? "" });
	if (!parsed.success) {
		log.warn("Rejected special text, invalid fields", { userId, sessionId });
		return errForm(STUDIO_FORM_INVALID_MESSAGE, parsed.error, "VALIDATION");
	}
	const data = parsed.data;

	let outcome: Done<"sessionId"> | Refused<SpecialFormResponse>;
	try {
		outcome = await prisma.$transaction(async (tx): Promise<Done<"sessionId"> | Refused<SpecialFormResponse>> => {
			const locked = await lockSpecial(tx, demoSessionId, sessionId);
			if (!locked.ok) return locked;
			await tx.classSession.update({ where: { id: sessionId }, data: { title: data.title, note: data.note } });
			return { ok: true, message: SPECIAL_SAVED_MESSAGE, sessionId };
		});
	} catch (error) {
		log.error("Failed to save a special's text", { userId, sessionId }, toError(error));
		return err(STUDIO_SAVE_FAILED_MESSAGE, "SERVER");
	}

	if (!outcome.ok) {
		log.warn("Refused special text", { userId, sessionId, reason: outcome.reason });
		revalidateStudio();
		return outcome.response;
	}
	log.info("Saved special text", { userId, sessionId });
	revalidateStudio();
	revalidatePath(ACCOUNT_PATH);
	revalidatePath(adminSessionPath(sessionId));
	revalidatePath(bookSessionPath(sessionId));
	return ok(outcome.message);
}

export async function removeSpecial(sessionId: string): Promise<ActionResponse> {
	const admin = await requireAdmin();
	if (isDalError(admin)) return admin;
	const { demoSessionId, id: userId } = admin.user;
	if (!isRecordId(sessionId)) return err(SPECIAL_GONE_MESSAGE, "NOT_FOUND");

	let outcome: Done<"sessionId"> | Refused<ActionResponse>;
	try {
		outcome = await prisma.$transaction(async (tx): Promise<Done<"sessionId"> | Refused<ActionResponse>> => {
			const locked = await lockSpecial(tx, demoSessionId, sessionId);
			if (!locked.ok) return locked;
			if (countsAsBooked(locked.special._count)) {
				return { ok: false, reason: "booked", response: err(SPECIAL_BOOKED_REMOVE_MESSAGE, "CONFLICT") };
			}
			await tx.classSession.delete({ where: { id: sessionId } });
			return { ok: true, message: specialRemovedMessage(locked.special.title ?? ""), sessionId };
		});
	} catch (error) {
		log.error("Failed to remove a special", { userId, sessionId }, toError(error));
		return err(STUDIO_SAVE_FAILED_MESSAGE, "SERVER");
	}

	if (!outcome.ok) {
		log.warn("Refused special removal", { userId, sessionId, reason: outcome.reason });
		revalidateStudio();
		return outcome.response;
	}
	log.info("Removed special", { userId, sessionId });
	revalidateStudio();
	revalidatePath(ACCOUNT_PATH);
	revalidatePath(adminSessionPath(sessionId));
	revalidatePath(bookSessionPath(sessionId));
	return ok(outcome.message);
}
