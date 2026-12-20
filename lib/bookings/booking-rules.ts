// The booking rules and user-facing strings, in one place so the form, the actions and the pages say the same thing.

// cuids are 25 characters and the regulars' booking ids are UUIDs (36). Anything longer can't be an id.
export const MAX_RECORD_ID_LENGTH = 64;

export function isRecordId(value: unknown): value is string {
	return typeof value === "string" && value.length > 0 && value.length <= MAX_RECORD_ID_LENGTH;
}

export const BOOKING_SAVE_FAILED_MESSAGE = "We could not save your booking. Try again in a moment.";
export const BOOKING_CANCEL_FAILED_MESSAGE = "We could not cancel your booking. Try again in a moment.";
export const BOOKING_SESSION_GONE_MESSAGE = "This session is no longer on the timetable.";

/** Why a booking was refused. The form shows each with its own alert (problemCopy). */
export type BookingProblem =
	| { kind: "no-dogs" }
	| { kind: "too-many"; requested: number; spotsLeft: number }
	| { kind: "unbookable" }
	| { kind: "full" }
	| { kind: "started" };

/** What bookSession returns with a refusal: the problem and the dog ids that were selected, so a re-render keeps them. */
export type BookingProblemPayload = { problem: BookingProblem; selected: string[] };

/** The page's state for a session: started wins, then no live dogs, then full, else the form. */
export type BookingStatus = "started" | "no-dogs" | "full" | "open";

export function bookingStatus({
	startsAt,
	spotsLeft,
	dogCount,
	now,
}: {
	startsAt: Date;
	spotsLeft: number;
	dogCount: number;
	now: Date;
}): BookingStatus {
	if (startsAt.getTime() <= now.getTime()) return "started";
	if (dogCount === 0) return "no-dogs";
	if (spotsLeft <= 0) return "full";
	return "open";
}

/** "In progress" from start to end, then "Finished". */
export function pastStatus(endsAt: Date, now: Date): "In progress" | "Finished" {
	return now.getTime() < endsAt.getTime() ? "In progress" : "Finished";
}
