import type { Weekday } from "@/lib/prisma";
import { formatLondonTime, londonDateOf } from "@/lib/dates/london-time";
import { deadlineLabel, heldForLabel, joinNames, plural, sessionContext, shortWhenLabel } from "@/lib/bookings/booking-copy";
import { shortDateLabel } from "@/lib/studio/timetable";
import { WEEKDAY_LABELS, minutesOfDay } from "@/lib/studio/weekdays";

// The admin studio's limits and every user-facing string about its edits, in one place (as lib/dogs/dog-rules.ts).

export const MAX_LIVE_CLASS_TYPES = 12;
export const MAX_LIVE_SLOTS = 40;
// Every row a demo holds, archived included. Removing a row that sessions still reference archives it, so the live caps
// alone don't bound a demo's rows; these do. Far above anything a visitor trying the admin would reach.
export const MAX_TOTAL_CLASS_TYPES = MAX_LIVE_CLASS_TYPES * 5;
export const MAX_TOTAL_SLOTS = MAX_LIVE_SLOTS * 5;
export const CLASS_NAME_MAX = 60;
export const CLASS_TEXT_MAX = 600; // description, who-for, owner note
export const DURATION_MIN = 10;
export const DURATION_MAX = 180;
export const DURATION_STEP = 5;
export const CAPACITY_MIN = 1;
export const CAPACITY_MAX = 30;
export const EARLIEST_START = "06:00";
export const LATEST_START = "21:00";
/** A session must end by 23:59 London time, so no session crosses midnight. */
export const LAST_END_MINUTES = 23 * 60 + 59;

// A new class type has no photo (image upload is out of scope). One constant, so the image is easy to swap.
export const NEW_CLASS_IMAGE = {
	imagePath: "/images/classes/senior-dog-gentle-stretch.webp",
	imageAlt: "A dog stretching on a yoga mat",
};

export const STUDIO_FORM_INVALID_MESSAGE = "Fix the problems with this form.";
export const STUDIO_SAVE_FAILED_MESSAGE = "We could not save this change. Nothing was changed. Try again.";
export const CLASS_TYPE_CAP_MESSAGE = `You can have up to ${MAX_LIVE_CLASS_TYPES} class types. Remove one to add another.`;
export const SLOT_CAP_MESSAGE = `The weekly schedule can hold up to ${MAX_LIVE_SLOTS} sessions. Remove one to add another.`;
// Removing a row doesn't free room under the total ceilings, so these don't say "Remove one".
export const CLASS_TYPE_TOTAL_CAP_MESSAGE = "This demo has reached its limit of new class types. Edit an existing one instead.";
export const SLOT_TOTAL_CAP_MESSAGE =
	"This demo has reached its limit of new sessions in the weekly schedule. Edit an existing one instead.";
export const CLASS_TYPE_GONE_MESSAGE = "This class type is no longer in the studio.";
export const SLOT_GONE_MESSAGE = "This session is no longer in the weekly schedule.";
export const SLOT_NO_CLASS_TYPE_MESSAGE = "Add a class type first.";
export const CLASS_TYPE_HAS_SPECIAL_MESSAGE = "This class has an upcoming special session. Change, remove or cancel it first.";
export const CLASS_TYPE_IN_USE_MESSAGE = "This class is still in the weekly schedule. Remove or change its sessions there first.";
export const SLOT_PAST_MIDNIGHT_MESSAGE = "This class would end after midnight. Pick an earlier start time.";
export const SPECIAL_TITLE_MAX = 60;
export const SPECIAL_NOTE_MAX = 300;
/** Running, upcoming specials per demo. Started and cancelled ones don't count; MAX_CANCELLED_SESSIONS bounds the cancelled. */
export const MAX_UPCOMING_SPECIALS = 6;
export const SPECIAL_ADDED_MESSAGE = "Special session added.";
export const SPECIAL_SAVED_MESSAGE = "Special session saved.";
export const SPECIAL_CAP_MESSAGE = `You can have up to ${MAX_UPCOMING_SPECIALS} upcoming special sessions. Remove or cancel one to add another.`;
export const SPECIAL_GONE_MESSAGE = "This special session is no longer on the timetable.";
export const SPECIAL_STARTED_MESSAGE = "This special session has already started, so it can't be changed.";
export const SPECIAL_CANCELLED_MESSAGE = "This special session was cancelled, so it can't be changed.";
export const SPECIAL_BOOKED_MESSAGE =
	"A dog is booked, held or waiting in this session, so only its title and note can change. Nothing was saved.";
export const SPECIAL_BOOKED_REMOVE_MESSAGE =
	"A dog is booked, held or waiting in this session, so it can't be removed. Cancel the session instead.";
export const SPECIAL_LOCKED_HINT =
	"A dog is booked, held or waiting, so only the title and note can change. To change anything else, cancel the session and add a new one.";
export const SPECIAL_PAST_MESSAGE = "Pick a date and time in the future.";
export const SPECIAL_PAST_MIDNIGHT_MESSAGE = "This session would end after midnight. Pick an earlier start time or a shorter length.";

/** "Pick a start no later than Fri 22 Jan, 09:31." */
export function specialWindowMessage(lastStart: Date): string {
	return `Pick a start no later than ${shortDateLabel(londonDateOf(lastStart))}, ${formatLondonTime(lastStart)}.`;
}

/** "Ravi Menon already has Doga on Sun 3 Jan, 15:00 to 16:00. Pick another time or instructor." */
export function specialClashMessage(instructorName: string, sessionTitle: string, startsAt: Date, endsAt: Date): string {
	return `${instructorName} already has ${sessionTitle} on ${shortWhenLabel(startsAt, endsAt)}. Pick another time or instructor.`;
}

export function specialRemovedMessage(title: string): string {
	return `${title} has been removed.`;
}

const SPECIAL_LEFT_LIST_MESSAGES: readonly string[] = [SPECIAL_GONE_MESSAGE, SPECIAL_STARTED_MESSAGE, SPECIAL_CANCELLED_MESSAGE];

/**
 * Whether a refusal means the special has left the Special sessions list. Its edit dialog goes with its row, so the message has
 * to be shown outside the dialog.
 */
export function specialLeftList(message: string): boolean {
	return SPECIAL_LEFT_LIST_MESSAGES.includes(message);
}
export const CLASS_TYPE_ADDED_MESSAGE = "Class type added.";
export const CLASS_TYPE_SAVED_MESSAGE = "Class type saved.";
export const ATTENDANCE_NOT_OPEN_MESSAGE = "Attendance opens when the session starts.";
export const ATTENDANCE_GONE_MESSAGE = "This dog is no longer booked into this session.";
export const ATTENDANCE_SAVE_FAILED_MESSAGE = "We could not save attendance. Try again.";
export const ADMIN_CANCEL_GONE_MESSAGE = "This booking was already cancelled.";
export const ADMIN_CANCEL_STARTED_MESSAGE = "This session has already started, so its bookings can't be cancelled.";
export const ADMIN_CANCEL_FAILED_MESSAGE = "We could not cancel this booking. Try again in a moment.";

// Cancelled rows are never deleted, and slot edits can always make new sessions to cancel, so this bounds a demo's rows.
export const MAX_CANCELLED_SESSIONS = 200;

export const SESSION_CANCEL_DONE_MESSAGE = "Session cancelled.";
/** The admin page's notice, and the answer to a stale attempt to change a cancelled session's bookings. */
export const SESSION_WAS_CANCELLED_MESSAGE = "This session was cancelled.";
export const SESSION_ALREADY_CANCELLED_MESSAGE = "This session was already cancelled.";
export const SESSION_CANCEL_STARTED_MESSAGE = "This session has already started, so it can't be cancelled.";
export const SESSION_CANCEL_LIMIT_MESSAGE = "This demo has reached its limit of cancelled sessions.";
export const SESSION_CANCEL_FAILED_MESSAGE = "We could not cancel this session. Try again in a moment.";

/** A session edits must leave alone: a dog is booked into it, or is on its waitlist (waiting or held). */
export function countsAsBooked(count: { bookingDogs: number; waitlistEntries: number }): boolean {
	return count.bookingDogs > 0 || count.waitlistEntries > 0;
}

/** A session a slot edit must never delete or replace: a booked or waitlisted one, or a cancelled one, even when empty. */
export function keptBySlotEdit(session: { cancelledAt: Date | null; _count: { bookingDogs: number; waitlistEntries: number } }): boolean {
	return session.cancelledAt !== null || countsAsBooked(session._count);
}

/**
 * Splits a slot's upcoming sessions for an edit: the ones it keeps, the ids it may replace, and how many kept ones are running
 * (not cancelled) and so count as booked.
 */
export function splitForSlotEdit<
	T extends { id: string; cancelledAt: Date | null; _count: { bookingDogs: number; waitlistEntries: number } },
>(sessions: T[]): { kept: T[]; replaceableIds: string[]; bookedKept: number } {
	const kept = sessions.filter(keptBySlotEdit);
	return {
		kept,
		replaceableIds: sessions.filter((session) => !keptBySlotEdit(session)).map((session) => session.id),
		bookedKept: kept.filter((session) => session.cancelledAt === null).length,
	};
}

/** The cancel session dialog. Held dogs count as on the waitlist, and zero counts are left out. */
export function cancelSessionDialogBody(className: string, startsAt: Date, booked: number, waitlisted: number): string {
	const verb = (count: number) => (count === 1 ? "is" : "are");
	const dogs = (count: number) => plural(count, "dog", "dogs");
	let counts = "Nobody is booked.";
	if (booked > 0 && waitlisted > 0) {
		counts = `${dogs(booked)} ${verb(booked)} booked and ${waitlisted} ${verb(waitlisted)} on the waitlist.`;
	} else if (booked > 0) {
		counts = `${dogs(booked)} ${verb(booked)} booked.`;
	} else if (waitlisted > 0) {
		counts = `${dogs(waitlisted)} ${verb(waitlisted)} on the waitlist.`;
	}
	return `${sessionContext(className, startsAt)}. ${counts} This cannot be undone.`;
}

/** "Booking cancelled. A spot is held for Biscuit until 16:30." The second sentence only when a spot was offered. */
export function bookingCancelledMessage(offer: { dogNames: readonly string[]; deadline: Date } | undefined, now: Date): string {
	if (!offer) return "Booking cancelled.";
	return `Booking cancelled. ${heldForLabel(offer.dogNames)} until ${deadlineLabel(offer.deadline, now)}.`;
}

/** The admin's cancel dialog: the owner and every dog on the booking. */
export function adminCancelDialogBody(ownerName: string, dogNames: readonly string[]): string {
	return `${ownerName}'s booking for ${joinNames(dogNames)}. The whole booking is cancelled. This cannot be undone.`;
}

/** Whether a session starting at `startTime` and lasting `durationMinutes` ends by 23:59 London time. */
export function endsByMidnight(startTime: string, durationMinutes: number): boolean {
	return minutesOfDay(startTime) + durationMinutes <= LAST_END_MINUTES;
}

export function duplicateClassNameMessage(name: string): string {
	return `There is already a class type called ${name}.`;
}

/**
 * "Fri 25 Dec, 18:00 has 5 dogs booked; capacity can't go below 5." ("1 dog" when 1). Held spots count too, so once
 * there are any it counts spots: "has 8 spots booked or held".
 */
export function capacityBelowBookedMessage(startsAt: Date, booked: number, held = 0): string {
	const when = `${shortDateLabel(londonDateOf(startsAt))}, ${formatLondonTime(startsAt)}`;
	if (held === 0) return `${when} has ${booked} ${booked === 1 ? "dog" : "dogs"} booked; capacity can't go below ${booked}.`;
	const total = booked + held;
	return `${when} has ${total} ${total === 1 ? "spot" : "spots"} booked or held; capacity can't go below ${total}.`;
}

export function durationPastMidnightMessage(weekday: Weekday, startTime: string): string {
	return `The ${WEEKDAY_LABELS[weekday]} ${startTime} session would end after midnight with this duration.`;
}

export function instructorClashMessage(instructorName: string, weekday: Weekday, startTime: string): string {
	return `${instructorName} already teaches on ${WEEKDAY_LABELS[weekday]} at ${startTime}.`;
}

export function classTypeRemovedMessage(name: string): string {
	return `${name} has been removed.`;
}

function sessionCount(count: number): string {
	return `${count} ${count === 1 ? "session" : "sessions"}`;
}

export function slotAddedMessage(created: number): string {
	return `Added to the schedule. ${sessionCount(created)} created.`;
}

/**
 * The flash after a slot edit. The kept sentence is shown only when a booked session kept its old time. The
 * wording follows the description even when only the class or instructor changed (see plan Assumptions).
 */
export function slotSavedMessage(updated: number, kept: number): string {
	const updatedPart = `Saved. ${updated} upcoming ${updated === 1 ? "session" : "sessions"} updated.`;
	if (kept === 0) return updatedPart;
	return `${updatedPart} ${kept} booked ${kept === 1 ? "session kept its" : "sessions kept their"} old time.`;
}

export function slotRemovedMessage(kept: number): string {
	if (kept === 0) return "Session removed from the schedule.";
	return `Session removed from the schedule. ${kept} booked ${kept === 1 ? "session kept." : "sessions kept."}`;
}
