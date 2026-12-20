import { ADMIN_PATH } from "@/lib/admin/paths";
import {
	addCalendarDays,
	calendarDateKey,
	dayOfWeek,
	londonDateOf,
	londonWallClockToUtc,
	type CalendarDate,
} from "@/lib/dates/london-time";
import { dayMonthLabel, shortDateLabel } from "@/lib/studio/timetable";

export const WEEK_DAYS = 7;
const WEEK_KEY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** A "YYYY-MM-DD" Monday, or null for anything else (a list, a bad date, another weekday). */
export function parseWeekKey(raw: unknown): CalendarDate | null {
	if (typeof raw !== "string") return null;
	const match = WEEK_KEY.exec(raw);
	if (!match) return null;
	const date = { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
	// Date.UTC rolls 2026-02-31 over into March, so the key has to read back unchanged.
	if (calendarDateKey(addCalendarDays(date, 0)) !== raw) return null;
	if (dayOfWeek(date) !== 1) return null;
	return date;
}

export type AdminWeek = { start: CalendarDate; label: string; previousHref: string | null; nextHref: string | null };

/**
 * The week to show: the requested Monday when it lies between the first and last weeks with sessions (always allowing
 * the current week), otherwise the current week. Previous and Next exist only inside that range.
 */
export function resolveAdminWeek(raw: string | string[] | undefined, now: Date, range: { first: Date; last: Date } | null): AdminWeek {
	const current = mondayOf(londonDateOf(now));
	const firstMonday = range ? mondayOf(londonDateOf(range.first)) : current;
	const lastMonday = range ? mondayOf(londonDateOf(range.last)) : current;
	const min = calendarDateKey(firstMonday) < calendarDateKey(current) ? firstMonday : current;
	const max = calendarDateKey(lastMonday) > calendarDateKey(current) ? lastMonday : current;
	const requested = parseWeekKey(raw);
	const inRange =
		requested !== null && calendarDateKey(requested) >= calendarDateKey(min) && calendarDateKey(requested) <= calendarDateKey(max);
	const start = requested && inRange ? requested : current;
	const key = calendarDateKey(start);
	return {
		start,
		label: weekLabel(start),
		previousHref: key > calendarDateKey(min) ? adminWeekHref(addCalendarDays(start, -WEEK_DAYS)) : null,
		nextHref: key < calendarDateKey(max) ? adminWeekHref(addCalendarDays(start, WEEK_DAYS)) : null,
	};
}

/** "21 Dec to 27 Dec". */
export function weekLabel(start: CalendarDate): string {
	return `${dayMonthLabel(start)} to ${dayMonthLabel(addCalendarDays(start, WEEK_DAYS - 1))}`;
}

/** The UTC instants the week runs between: London midnight on its Monday and on the next Monday. */
export function weekBounds(start: CalendarDate): { from: Date; to: Date } {
	return {
		from: londonWallClockToUtc(start, "00:00"),
		to: londonWallClockToUtc(addCalendarDays(start, WEEK_DAYS), "00:00"),
	};
}

/**
 * The week's bounds cut to the demo's own first and last session, or null when the demo has none. The week read then
 * never reaches past the sessions the range check found, however wide or full the week is.
 */
export function weekWithinRange(
	bounds: { from: Date; to: Date },
	range: { first: Date; last: Date } | null,
): { from: Date; to: Date } | null {
	if (!range) return null;
	// The last session starts at range.last, so the read's end is the instant after it (the end is exclusive).
	const lastInstant = new Date(range.last.getTime() + 1);
	const from = bounds.from.getTime() > range.first.getTime() ? bounds.from : range.first;
	const to = bounds.to.getTime() < lastInstant.getTime() ? bounds.to : lastInstant;
	return from.getTime() < to.getTime() ? { from, to } : null;
}

export type AdminDay<S> = { key: string; label: string; sessions: S[] };

/** Monday to Sunday of the week from `start`, each with its sessions in input order. "Mon 21 Dec" labels. */
export function buildAdminWeek<S extends { startsAt: Date }>(sessions: readonly S[], start: CalendarDate): AdminDay<S>[] {
	const days: AdminDay<S>[] = [];
	for (let offset = 0; offset < WEEK_DAYS; offset++) {
		const date = addCalendarDays(start, offset);
		const key = calendarDateKey(date);
		days.push({
			key,
			label: shortDateLabel(date),
			sessions: sessions.filter((session) => calendarDateKey(londonDateOf(session.startsAt)) === key),
		});
	}
	return days;
}

/** The Monday of `date`'s week (the studio's week runs Monday to Sunday). dayOfWeek is 0 for Sunday, so Monday is 1. */
export function mondayOf(date: CalendarDate): CalendarDate {
	return addCalendarDays(date, -((dayOfWeek(date) + 6) % 7));
}

/** The admin timetable at the week starting `monday`. */
export function adminWeekHref(monday: CalendarDate): string {
	return `${ADMIN_PATH}?week=${calendarDateKey(monday)}`;
}
