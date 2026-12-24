import { z } from "zod";
import { formatLondonTime, londonDateOf } from "@/lib/dates/london-time";
import { joinNames, sessionContext } from "@/lib/bookings/booking-copy";
import { SESSION_CANCELLED_MESSAGE } from "@/lib/bookings/booking-rules";
import { DOG_NAME_MAX, MAX_DOGS } from "@/lib/dogs/dog-rules";
import { shortDateLabel } from "@/lib/studio/timetable";

// The booking actions' confirmation rides in a cookie to My bookings, the dog flash's pattern. The cookie is writable
// from the client, so the payload is checked with Zod before anything is shown.
export const BOOKING_FLASH_COOKIE = "booking-flash";
/** My bookings and the account pages' path. */
export const ACCOUNT_PATH = "/account";
/** The flash cookie is scoped to the account page, where My bookings shows it. */
export const BOOKING_FLASH_PATH = ACCOUNT_PATH;
export const BOOKING_FLASH_MAX_AGE_SECONDS = 60;
const CLASS_NAME_MAX = 100;

const flashSchema = z.discriminatedUnion("kind", [
	z.object({
		kind: z.literal("booked"),
		dogs: z.array(z.string().min(1).max(DOG_NAME_MAX)).min(1).max(MAX_DOGS),
		className: z.string().min(1).max(CLASS_NAME_MAX),
		startsAt: z.iso.datetime(),
	}),
	z.object({ kind: z.literal("cancelled"), className: z.string().min(1).max(CLASS_NAME_MAX), startsAt: z.iso.datetime() }),
	z.object({ kind: z.literal("already-cancelled") }),
	z.object({ kind: z.literal("started") }),
	z.object({ kind: z.literal("session-cancelled") }),
	z.object({ kind: z.literal("joined"), dogs: z.array(z.string().min(1).max(DOG_NAME_MAX)).min(1).max(MAX_DOGS) }),
	z.object({ kind: z.literal("declined"), spots: z.number().int().min(1).max(MAX_DOGS) }),
	z.object({ kind: z.literal("left"), dog: z.string().min(1).max(DOG_NAME_MAX) }),
	z.object({ kind: z.literal("not-waiting") }),
]);
export type BookingFlash = z.infer<typeof flashSchema>;
export type BookingFlashMessage = { tone: "success" | "info"; title: string; body?: string };

/**
 * The cookie value. The nonce makes each flash's value unique, so the page can key its notice on the raw value and a second
 * identical flash (leaving two waitlists in a row) is announced and shown again. The parser strips it.
 */
export function encodeBookingFlash(flash: BookingFlash): string {
	return JSON.stringify({ ...flash, nonce: crypto.randomUUID() });
}

/** The flash for a cookie value, or null when there is none or it isn't one the booking actions wrote. */
export function bookingFlashMessage(value: string | undefined): BookingFlashMessage | null {
	if (!value) return null;
	let parsed: unknown;
	try {
		parsed = JSON.parse(value);
	} catch {
		return null;
	}
	const result = flashSchema.safeParse(parsed);
	if (!result.success) return null;
	const flash = result.data;
	switch (flash.kind) {
		case "booked": {
			const at = new Date(flash.startsAt);
			return {
				tone: "success",
				title: "Booking confirmed.",
				body: `${joinNames(flash.dogs)} ${flash.dogs.length > 1 ? "are" : "is"} booked into ${flash.className} on ${shortDateLabel(londonDateOf(at))} at ${formatLondonTime(at)}. A confirmation is in the demo inbox.`,
			};
		}
		case "cancelled":
			return {
				tone: "success",
				title: "Booking cancelled.",
				body: `${sessionContext(flash.className, new Date(flash.startsAt))}. A confirmation is in the demo inbox.`,
			};
		case "already-cancelled":
			return { tone: "info", title: "This booking was already cancelled." };
		case "started":
			return { tone: "info", title: "This session has already started.", body: "Choose a later session from the timetable." };
		case "session-cancelled":
			return { tone: "info", title: SESSION_CANCELLED_MESSAGE, body: "The studio cancelled it." };
		case "joined":
			return {
				tone: "success",
				title: `${joinNames(flash.dogs)} ${flash.dogs.length > 1 ? "are" : "is"} on the waitlist.`,
			};
		case "declined":
			return { tone: "success", title: `You have given up ${flash.spots > 1 ? "the spots" : "the spot"}.` };
		case "left":
			return { tone: "success", title: `${flash.dog} has left the waitlist.` };
		case "not-waiting":
			return { tone: "info", title: "This was already removed from the waitlist." };
	}
}
