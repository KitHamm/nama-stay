"use server";

import { revalidatePath } from "next/cache";
import { err, ok, type ActionResponse } from "@kithamm/action-response";
import { createLogger } from "@kithamm/logger";
import { isDalError, requireAdmin } from "@/lib/dal";
import { isRecordId } from "@/lib/bookings/booking-rules";
import {
	ATTENDANCE_GONE_MESSAGE,
	ATTENDANCE_NOT_OPEN_MESSAGE,
	ATTENDANCE_SAVE_FAILED_MESSAGE,
	SESSION_WAS_CANCELLED_MESSAGE,
} from "@/lib/admin/studio-rules";
import { adminSessionPath } from "@/lib/admin/paths";
import { isPrismaError, prisma, type Attendance } from "@/lib/prisma";
import { toError } from "@/lib/to-error";

const log = createLogger("attendanceActions");

const MARKS = ["PRESENT", "ABSENT"] as const;

// The mark comes from the client, so it is checked against the enum's values before it reaches Prisma.
function isMark(value: unknown): value is Attendance {
	return typeof value === "string" && MARKS.some((mark) => mark === value);
}

/**
 * Sets one booked dog's attendance (null clears it). Only for a session of the admin's demo that has started; a
 * made-up id, another demo's or a dog no longer booked is NOT_FOUND. The client reverts its button on any failure.
 */
export async function markAttendance(bookingDogId: string, mark: Attendance | null): Promise<ActionResponse> {
	const admin = await requireAdmin();
	if (isDalError(admin)) return admin;
	const { demoSessionId, id: userId } = admin.user;
	if (!isRecordId(bookingDogId)) return err(ATTENDANCE_GONE_MESSAGE, "NOT_FOUND");
	if (mark !== null && !isMark(mark)) {
		log.warn("Rejected attendance, invalid mark", { userId, bookingDogId });
		return err(ATTENDANCE_SAVE_FAILED_MESSAGE, "VALIDATION");
	}
	const now = new Date();

	let sessionId: string;
	try {
		const row = await prisma.bookingDog.findFirst({
			where: { id: bookingDogId, demoSessionId },
			select: { classSessionId: true, classSession: { select: { startsAt: true, cancelledAt: true } } },
		});
		if (!row) {
			log.warn("Refused attendance, dog not booked here", { userId, bookingDogId });
			return err(ATTENDANCE_GONE_MESSAGE, "NOT_FOUND");
		}
		if (row.classSession.cancelledAt) {
			log.warn("Refused attendance, session cancelled", { userId, bookingDogId });
			return err(SESSION_WAS_CANCELLED_MESSAGE, "CONFLICT");
		}
		if (row.classSession.startsAt.getTime() > now.getTime()) {
			log.warn("Refused attendance, session not started", { userId, bookingDogId });
			return err(ATTENDANCE_NOT_OPEN_MESSAGE, "CONFLICT");
		}
		// A booking can't be cancelled after the start, so the row can't vanish between the read and this write. If it
		// does (P2025), the answer is the same as a missing row.
		await prisma.bookingDog.update({
			where: { id: bookingDogId },
			data: { attendance: mark, attendanceMarkedAt: mark ? now : null },
		});
		sessionId = row.classSessionId;
	} catch (error) {
		if (isPrismaError(error, "P2025")) return err(ATTENDANCE_GONE_MESSAGE, "NOT_FOUND");
		log.error("Failed to mark attendance", { userId, bookingDogId }, toError(error));
		return err(ATTENDANCE_SAVE_FAILED_MESSAGE, "SERVER");
	}

	log.info("Marked attendance", { userId, bookingDogId });
	revalidatePath(adminSessionPath(sessionId));
	return ok("Attendance saved");
}
