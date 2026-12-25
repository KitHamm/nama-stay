import { calendarDateKey, formatLondonTime, londonDateOf } from "@/lib/dates/london-time";
import { SESSION_CANCELLED_MESSAGE, type BookingProblem } from "@/lib/bookings/booking-rules";
import type { OwnerPlace } from "@/lib/waitlist/waitlist-rules";
import { longDateLabel, shortDateLabel } from "@/lib/studio/timetable";

export function plural(count: number, one: string, many: string): string {
	return `${count} ${count === 1 ? one : many}`;
}

/** "Biscuit", "Biscuit and Juniper", "A, B and C". */
export function joinNames(names: readonly string[]): string {
	if (names.length <= 1) return names.join("");
	return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** "Doga, Sun 20 Dec at 10:00": screen-reader context for buttons, and the dialog's and cancel flash's wording. */
export function sessionContext(className: string, startsAt: Date): string {
	return `${className}, ${shortDateLabel(londonDateOf(startsAt))} at ${formatLondonTime(startsAt)}`;
}

/** "Sunday 20 December, 10:00 to 11:00" (booking page summary). */
export function longWhenLabel(startsAt: Date, endsAt: Date): string {
	return `${longDateLabel(londonDateOf(startsAt))}, ${formatLondonTime(startsAt)} to ${formatLondonTime(endsAt)}`;
}

/** "Sun 20 Dec, 10:00 to 11:00" (My bookings tables). */
export function shortWhenLabel(startsAt: Date, endsAt: Date): string {
	return `${shortDateLabel(londonDateOf(startsAt))}, ${formatLondonTime(startsAt)} to ${formatLondonTime(endsAt)}`;
}

/** "Sun 20 Dec, 10:00" (the full state's other sessions). */
export function dayTimeLabel(startsAt: Date): string {
	return `${shortDateLabel(londonDateOf(startsAt))}, ${formatLondonTime(startsAt)}`;
}

/** "6 dogs", or "6 pairs" when the owner joins. */
export function capacityLabel(capacity: number, ownerAttends: boolean): string {
	return ownerAttends ? plural(capacity, "pair", "pairs") : plural(capacity, "dog", "dogs");
}

/** "6 dogs, 2 spots left", or "6 pairs, 2 spots left" when the owner joins. */
export function capacitySummary(capacity: number, spotsLeft: number, ownerAttends: boolean): string {
	return `${capacityLabel(capacity, ownerAttends)}, ${plural(spotsLeft, "spot", "spots")} left`;
}

/** The hint under the dog checklist for `selected` dogs. */
export type CapacityHint = { kind: "hint"; text: string } | { kind: "warning"; title: string; body: string };

export function capacityHint(spotsLeft: number, selected: number): CapacityHint {
	if (selected === 0) {
		return { kind: "hint", text: `${plural(spotsLeft, "spot", "spots")} left. Choose the dogs who are coming.` };
	}
	if (selected > spotsLeft) {
		return {
			kind: "warning",
			title: `Not enough spots for ${selected} dogs.`,
			body: `This session has ${plural(spotsLeft, "spot", "spots")} left. Remove ${plural(selected - spotsLeft, "dog", "dogs")} from your selection, or choose another session.`,
		};
	}
	return {
		kind: "hint",
		text: `${plural(selected, "spot", "spots")} of ${spotsLeft} will be used. ${spotsLeft - selected} left after your booking.`,
	};
}

/** The alert for a refused booking. */
export function problemCopy(problem: BookingProblem): { tone: "error" | "info"; title: string; body?: string } {
	switch (problem.kind) {
		case "no-dogs":
			return { tone: "error", title: "Choose at least one dog.", body: "Select the dogs who are coming to this session." };
		case "too-many":
			return {
				tone: "error",
				title: `We cannot book ${problem.requested} dogs.`,
				body: `There ${problem.spotsLeft === 1 ? "is" : "are"} only ${plural(problem.spotsLeft, "spot", "spots")} left. Remove ${plural(problem.requested - problem.spotsLeft, "dog", "dogs")} from your selection or choose another session.`,
			};
		case "unbookable":
			return { tone: "error", title: "Some of these dogs can no longer be booked into this session." };
		case "unjoinable":
			return { tone: "error", title: "Some of these dogs can no longer join this waitlist." };
		case "spots-open":
			return { tone: "info", title: "A spot is available. You can book now." };
		case "hold-ended":
			return { tone: "error", title: "This hold has ended.", body: "Nothing was booked. This page shows the session as it is now." };
		case "full":
			return { tone: "error", title: "This session is full.", body: "There are no spots left. Another time may suit you." };
		case "started":
			return { tone: "info", title: "This session has already started.", body: "Choose a later session from the timetable." };
		case "cancelled":
			return { tone: "info", title: SESSION_CANCELLED_MESSAGE };
		case "changed":
			return {
				tone: "error",
				title: "This session has changed.",
				body: "Nothing was booked. Check the details above, then book again if they suit you.",
			};
	}
}

/** "16:30", or "16:30 on Sun 20 Dec" when it isn't today in London. Reads after "until". */
export function deadlineLabel(deadline: Date, now: Date): string {
	const day = londonDateOf(deadline);
	const time = formatLondonTime(deadline);
	return calendarDateKey(day) === calendarDateKey(londonDateOf(now)) ? time : `${time} on ${shortDateLabel(day)}`;
}

/** "A spot is held for Biscuit" or "Spots are held for Biscuit and Juniper". */
export function heldForLabel(dogNames: readonly string[]): string {
	return `${dogNames.length > 1 ? "Spots are" : "A spot is"} held for ${joinNames(dogNames)}`;
}

/** Why a dog can't be ticked in the booking or waitlist form, or undefined when it can. */
export function dogUnavailableReason(dog: { alreadyBooked: boolean; place?: OwnerPlace }): string | undefined {
	if (dog.alreadyBooked) return "Already booked in this session";
	return dog.place ? "Already on the waitlist" : undefined;
}

/** The decline dialog's body. */
export function declineDialogBody(context: string, dogNames: readonly string[]): string {
	const passes = dogNames.length > 1 ? "The spots pass" : "The spot passes";
	return `${context}, for ${joinNames(dogNames)}. ${passes} to the next dog in line. You can join the waitlist again if the session is still full.`;
}

/** The cancel dialog's body. */
export function cancelDialogBody(className: string, startsAt: Date, dogNames: readonly string[]): string {
	const places = dogNames.length > 1 ? "places" : "place";
	return `${sessionContext(className, startsAt)}, for ${joinNames(dogNames)}. The ${places} will be released. This cannot be undone, but you can book again if spots remain.`;
}
