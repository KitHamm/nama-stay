import "server-only";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { errPayload, type ResponseErrorPayload } from "@kithamm/action-response";
import { isRecordId, type BookingProblem, type BookingProblemPayload } from "@/lib/bookings/booking-rules";
import { bookSessionPath } from "@/lib/bookings/links";
import {
	ACCOUNT_PATH,
	BOOKING_FLASH_COOKIE,
	BOOKING_FLASH_MAX_AGE_SECONDS,
	BOOKING_FLASH_PATH,
	encodeBookingFlash,
	type BookingFlash,
} from "@/lib/bookings/flash";
import { problemCopy } from "@/lib/bookings/booking-copy";
import { MAX_DOGS } from "@/lib/dogs/dog-rules";
import { TIMETABLE_PATH } from "@/lib/studio/timetable";

// The booking, waitlist and cancel actions share these: reading the dog checklist, refusing with the page re-rendered, and
// flashing My bookings.

/** The selected dog ids: trimmed, de-duplicated. Null when any value isn't an id or there are more than MAX_DOGS. */
export function readDogIds(formData: FormData): string[] | null {
	const ids = new Set<string>();
	for (const value of formData.getAll("dog")) {
		if (typeof value !== "string") return null;
		const id = value.trim();
		if (!isRecordId(id)) return null;
		ids.add(id);
	}
	if (ids.size > MAX_DOGS) return null;
	return [...ids];
}

/** Sets the flash for My bookings and goes there. Called only after a write, outside any try/catch. */
export async function flashToAccount(flash: BookingFlash): Promise<never> {
	(await cookies()).set(BOOKING_FLASH_COOKIE, encodeBookingFlash(flash), {
		path: BOOKING_FLASH_PATH,
		maxAge: BOOKING_FLASH_MAX_AGE_SECONDS,
		sameSite: "lax",
		secure: process.env.NODE_ENV === "production",
		// Not httpOnly on purpose: the flash is deleted in the browser once shown, so a refresh doesn't repeat it.
		httpOnly: false,
	});
	revalidatePath(ACCOUNT_PATH);
	revalidatePath(TIMETABLE_PATH);
	redirect(ACCOUNT_PATH);
}

/**
 * A refused form: the page re-renders with the current state, and the response echoes the selection so the ticks stay. The
 * caller logs the refusal.
 */
export function refusal(sessionId: string, problem: BookingProblem, selected: string[]): ResponseErrorPayload<BookingProblemPayload> {
	revalidatePath(bookSessionPath(sessionId));
	return errPayload(problemCopy(problem).title, { problem, selected }, problem.kind === "no-dogs" ? "VALIDATION" : "CONFLICT");
}
