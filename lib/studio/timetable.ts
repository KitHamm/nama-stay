import type { BadgeTone } from "@/components/ui/Badge";
import { addCalendarDays, calendarDateKey, dayOfWeek, londonDateOf, type CalendarDate } from "@/lib/dates/london-time";

/** The timetable shows today and the next six London calendar days. */
export const TIMETABLE_DAYS = 7;

/** At this many spots left or fewer (but more than 0) a session shows "Only N left". */
export const ALMOST_FULL_AT = 2;

export const TIMETABLE_PATH = "/timetable";

// Fixed names rather than Intl, so labels never depend on the server's ICU data (en-GB "Sept", for one).
const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTH_LONG = [
	"January",
	"February",
	"March",
	"April",
	"May",
	"June",
	"July",
	"August",
	"September",
	"October",
	"November",
	"December",
];

export type TimetableDay<S> = {
	/** calendarDateKey of the day, for React keys and heading ids. */
	key: string;
	/** "Today", "Tomorrow", then the weekday name ("Monday"). */
	heading: string;
	/** "19 Dec", shown beside the heading. */
	dateLabel: string;
	/** "Sat 19 Dec", used in each card's screen reader label. */
	shortLabel: string;
	sessions: S[];
};

export type SpotsStatus = "open" | "almost" | "full";

/** The badge tone for each spots state: open is brand, almost full is warning, full is muted. */
export const SPOTS_TONE: Record<SpotsStatus, BadgeTone> = { open: "brand", almost: "warning", full: "muted" };

/** The day and month of `date` as shown beside a heading ("19 Dec"). */
export function dayMonthLabel(date: CalendarDate): string {
	return `${date.day} ${MONTH_SHORT[date.month - 1]}`;
}

/** The weekday and day and month of `date` ("Sat 19 Dec"). */
export function shortDateLabel(date: CalendarDate): string {
	return `${WEEKDAY_SHORT[dayOfWeek(date)]} ${dayMonthLabel(date)}`;
}

/** The weekday, day and full month of `date` ("Sunday 20 December"). */
export function longDateLabel(date: CalendarDate): string {
	return `${WEEKDAY_NAMES[dayOfWeek(date)]} ${date.day} ${MONTH_LONG[date.month - 1]}`;
}

/** The seven London days starting today, with each day's sessions that have not yet started, in their input order. */
export function buildWeek<S extends { startsAt: Date }>(sessions: readonly S[], now: Date): TimetableDay<S>[] {
	const today = londonDateOf(now);
	const days: TimetableDay<S>[] = Array.from({ length: TIMETABLE_DAYS }, (_, offset) => {
		const date = addCalendarDays(today, offset);
		const heading = offset === 0 ? "Today" : offset === 1 ? "Tomorrow" : WEEKDAY_NAMES[dayOfWeek(date)];
		return {
			key: calendarDateKey(date),
			heading,
			dateLabel: dayMonthLabel(date),
			shortLabel: shortDateLabel(date),
			sessions: [],
		};
	});
	const byKey = new Map(days.map((day) => [day.key, day]));
	for (const session of sessions) {
		// A session that has started drops off, even though the DAL already filters, so the page holds the rule whatever feeds it.
		if (session.startsAt.getTime() <= now.getTime()) continue;
		// Sessions outside the seven days find no day and are dropped (the DAL returns 28 days).
		byKey.get(calendarDateKey(londonDateOf(session.startsAt)))?.sessions.push(session);
	}
	return days;
}

/** The spots still free: capacity minus booked dogs, never below 0. */
export function spotsLeft(capacity: number, bookedDogs: number): number {
	return Math.max(0, capacity - bookedDogs);
}

/** How full a session is, with the label shown on its badge. */
export function spotsStatus(left: number): { status: SpotsStatus; label: string } {
	if (left <= 0) return { status: "full", label: "Full" };
	if (left <= ALMOST_FULL_AT) return { status: "almost", label: `Only ${left} left` };
	return { status: "open", label: `${left} spots left` };
}

/**
 * The class slug the visitor asked for. The slug only ever matches the visitor's own class types, and anything else
 * (missing, empty, unknown, repeated) means all classes.
 */
export function resolveClassFilter(raw: string | readonly string[] | null | undefined, slugs: readonly string[]): string | null {
	const value = typeof raw === "string" ? raw : raw?.length === 1 ? raw[0] : undefined;
	if (value === undefined) return null;
	const slug = value.trim();
	return slugs.includes(slug) ? slug : null;
}

/** The timetable's address for a class filter, or for all classes when `slug` is null or empty. */
export function timetableHref(slug: string | null): string {
	if (!slug) return TIMETABLE_PATH;
	return `${TIMETABLE_PATH}?class=${encodeURIComponent(slug)}`;
}
