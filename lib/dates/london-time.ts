// The studio's clock. Every wall-clock concept (a slot's start, "today") goes through this file, never through
// local-time getters, so the server's own time zone never matters (standards §3).
export const STUDIO_TIME_ZONE = "Europe/London";

/** A date on the London calendar. month is 1 to 12. */
export type CalendarDate = { year: number; month: number; day: number };

type LondonParts = CalendarDate & { hour: number; minute: number; second: number };

const LONDON_PARTS = new Intl.DateTimeFormat("en-GB", {
	timeZone: STUDIO_TIME_ZONE,
	year: "numeric",
	month: "numeric",
	day: "numeric",
	hour: "numeric",
	minute: "numeric",
	second: "numeric",
	hourCycle: "h23",
});

const WALL_CLOCK_TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

function londonParts(instant: Date): LondonParts {
	const parts = LONDON_PARTS.formatToParts(instant);
	const read = (type: keyof LondonParts) => {
		const part = parts.find((p) => p.type === type);
		if (!part) throw new Error(`Intl returned no ${type} for ${STUDIO_TIME_ZONE}`);
		return Number(part.value);
	};
	return {
		year: read("year"),
		month: read("month"),
		day: read("day"),
		hour: read("hour"),
		minute: read("minute"),
		second: read("second"),
	};
}

/** How far London's clock is ahead of UTC at `instant`, in milliseconds: 0 in winter (GMT), one hour in summer (BST). */
function londonOffsetMs(instant: Date): number {
	const p = londonParts(instant);
	const wallClockAsUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
	// The formatter has no milliseconds, so compare with the instant rounded down to the second.
	return wallClockAsUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

/** The London calendar date at `instant`. */
export function londonDateOf(instant: Date): CalendarDate {
	const { year, month, day } = londonParts(instant);
	return { year, month, day };
}

const LONDON_TIME = new Intl.DateTimeFormat("en-GB", {
	timeZone: STUDIO_TIME_ZONE,
	hour: "2-digit",
	minute: "2-digit",
	hourCycle: "h23",
});

/** The London wall-clock time at `instant`, "HH:MM" on the 24-hour clock ("09:30"). */
export function formatLondonTime(instant: Date): string {
	return LONDON_TIME.format(instant);
}

/** A stable key for a calendar date, "YYYY-MM-DD", for comparing and grouping dates. */
export function calendarDateKey(date: CalendarDate): string {
	return `${date.year}-${String(date.month).padStart(2, "0")}-${String(date.day).padStart(2, "0")}`;
}

/** `date` moved by `days` calendar days (negative goes back). */
const CALENDAR_DATE_KEY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** A "YYYY-MM-DD" date as a calendar date, or null for anything else, including a day that doesn't exist. */
export function parseCalendarDateKey(raw: string): CalendarDate | null {
	const match = CALENDAR_DATE_KEY.exec(raw);
	if (!match) return null;
	const date = { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
	// Date.UTC rolls 2026-02-31 over into March, so the key has to read back unchanged.
	if (calendarDateKey(addCalendarDays(date, 0)) !== raw) return null;
	return date;
}

export function addCalendarDays(date: CalendarDate, days: number): CalendarDate {
	const moved = new Date(Date.UTC(date.year, date.month - 1, date.day + days));
	return { year: moved.getUTCFullYear(), month: moved.getUTCMonth() + 1, day: moved.getUTCDate() };
}

/** Day of the week of `date`: 0 is Sunday, 6 is Saturday (JavaScript's numbering). */
export function dayOfWeek(date: CalendarDate): number {
	return new Date(Date.UTC(date.year, date.month - 1, date.day)).getUTCDay();
}

/** Reads a 24-hour "HH:MM" time. Throws on anything else, so a bad template or row fails loudly. */
export function parseWallClockTime(time: string): { hour: number; minute: number } {
	const match = WALL_CLOCK_TIME.exec(time);
	if (!match) throw new Error(`Invalid wall-clock time "${time}", expected HH:MM`);
	return { hour: Number(match[1]), minute: Number(match[2]) };
}

/**
 * The UTC instant of London wall-clock `time` ("HH:MM") on London date `date`. Correct either side of a clock change.
 * In the hour the clocks skip (spring) a time moves an hour later; in the hour they repeat (autumn) it resolves to the
 * second, GMT, occurrence. The studio has no slots between 01:00 and 02:00, where that happens.
 */
export function londonWallClockToUtc(date: CalendarDate, time: string): Date {
	const { hour, minute } = parseWallClockTime(time);
	const wallClockAsUtc = Date.UTC(date.year, date.month - 1, date.day, hour, minute);
	// First guess with the offset at the wall-clock time read as UTC, then correct with the offset at that guess, which
	// differs only when a clock change falls between the two.
	const guess = wallClockAsUtc - londonOffsetMs(new Date(wallClockAsUtc));
	return new Date(wallClockAsUtc - londonOffsetMs(new Date(guess)));
}
