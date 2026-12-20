import type { Weekday } from "@/lib/prisma";
import { parseWallClockTime } from "@/lib/dates/london-time";

/** The studio's week, Monday first: the order of the schedule list and the day choice. A tuple, so z.enum takes it. */
export const WEEKDAYS = [
	"MONDAY",
	"TUESDAY",
	"WEDNESDAY",
	"THURSDAY",
	"FRIDAY",
	"SATURDAY",
	"SUNDAY",
] as const satisfies readonly Weekday[];

export const WEEKDAY_LABELS: Record<Weekday, string> = {
	MONDAY: "Monday",
	TUESDAY: "Tuesday",
	WEDNESDAY: "Wednesday",
	THURSDAY: "Thursday",
	FRIDAY: "Friday",
	SATURDAY: "Saturday",
	SUNDAY: "Sunday",
};

/** Short day names for slug prefixes ("tue-senior"). */
export const WEEKDAY_SHORT: Record<Weekday, string> = {
	MONDAY: "mon",
	TUESDAY: "tue",
	WEDNESDAY: "wed",
	THURSDAY: "thu",
	FRIDAY: "fri",
	SATURDAY: "sat",
	SUNDAY: "sun",
};

export function isWeekday(value: unknown): value is Weekday {
	return WEEKDAYS.some((day) => day === value);
}

/** Minutes after midnight of a "HH:MM" wall-clock time. */
export function minutesOfDay(time: string): number {
	const { hour, minute } = parseWallClockTime(time);
	return hour * 60 + minute;
}

const WEEKDAY_ORDER: Record<Weekday, number> = Object.fromEntries(WEEKDAYS.map((day, index) => [day, index])) as Record<Weekday, number>;

/** Slots in schedule order: Monday first, then by start time ("HH:MM" sorts as text). */
export function compareSlots(a: { weekday: Weekday; startTime: string }, b: { weekday: Weekday; startTime: string }): number {
	return WEEKDAY_ORDER[a.weekday] - WEEKDAY_ORDER[b.weekday] || (a.startTime < b.startTime ? -1 : a.startTime > b.startTime ? 1 : 0);
}
