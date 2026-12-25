// The booking rules and user-facing strings, in one place so the form, the actions and the pages say the same thing.
import type { ResponseError, ResponseErrorPayload } from "@kithamm/action-response";

// cuids are 25 characters and the regulars' booking ids are UUIDs (36). Anything longer can't be an id.
export const MAX_RECORD_ID_LENGTH = 64;

export function isRecordId(value: unknown): value is string {
	return typeof value === "string" && value.length > 0 && value.length <= MAX_RECORD_ID_LENGTH;
}

export const BOOKING_SAVE_FAILED_MESSAGE = "We could not save your booking. Try again in a moment.";
export const BOOKING_CANCEL_FAILED_MESSAGE = "We could not cancel your booking. Try again in a moment.";
export const BOOKING_SESSION_GONE_MESSAGE = "This session is no longer on the timetable.";
export const SESSION_CANCELLED_MESSAGE = "This session has been cancelled.";

/**
 * Why a booking, a waitlist join or a hold claim was refused. The form shows each with its own alert (problemCopy).
 * `unjoinable` and `spots-open` come from joining the waitlist; `hold-ended` from claiming a spot past its deadline.
 */
export type BookingProblem =
	| { kind: "no-dogs" }
	| { kind: "too-many"; requested: number; spotsLeft: number }
	| { kind: "unbookable" }
	| { kind: "unjoinable" }
	| { kind: "spots-open" }
	| { kind: "hold-ended" }
	| { kind: "full" }
	| { kind: "started" }
	| { kind: "cancelled" }
	| { kind: "changed" };

/** The hidden booking form field that carries specialDetailsKey as the page showed it. */
export const SHOWN_DETAILS_FIELD = "shownDetails";

/**
 * When, what and with whom a special is. The booking form sends the one it showed: an admin can move a special until someone
 * books it, and a booking made from the old page must not land in the moved session.
 */
export function specialDetailsKey(session: { startsAt: Date; endsAt: Date; classTypeId: string; instructorId: string }): string {
	return [session.startsAt.toISOString(), session.endsAt.toISOString(), session.classTypeId, session.instructorId].join("|");
}

/** What bookSession returns with a refusal: the problem and the dog ids that were selected, so a re-render keeps them. */
export type BookingProblemPayload = { problem: BookingProblem; selected: string[] };

/** The problem in a refused form response, or null when there is none (no response yet, or a plain error). */
export function problemOf(response: ResponseError | ResponseErrorPayload<BookingProblemPayload> | undefined): BookingProblem | null {
	return response && "payload" in response ? response.payload.problem : null;
}

/** The page's state for a session: cancelled wins, then started, then no live dogs, then full, else the form. */
export type BookingStatus = "cancelled" | "started" | "no-dogs" | "full" | "open";

export function bookingStatus({
	startsAt,
	spotsLeft,
	dogCount,
	now,
	cancelled = false,
}: {
	startsAt: Date;
	spotsLeft: number;
	dogCount: number;
	now: Date;
	cancelled?: boolean;
}): BookingStatus {
	if (cancelled) return "cancelled";
	if (startsAt.getTime() <= now.getTime()) return "started";
	if (dogCount === 0) return "no-dogs";
	if (spotsLeft <= 0) return "full";
	return "open";
}

/** "In progress" from start to end, then "Finished". */
export function pastStatus(endsAt: Date, now: Date): "In progress" | "Finished" {
	return now.getTime() < endsAt.getTime() ? "In progress" : "Finished";
}
