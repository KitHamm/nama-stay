import { ADMIN_PATH } from "@/lib/admin/paths";
import { addCalendarDays, calendarDateKey, dayOfWeek, type CalendarDate } from "@/lib/dates/london-time";

/** The Monday of `date`'s week (the studio's week runs Monday to Sunday). dayOfWeek is 0 for Sunday, so Monday is 1. */
export function mondayOf(date: CalendarDate): CalendarDate {
	return addCalendarDays(date, -((dayOfWeek(date) + 6) % 7));
}

/** The admin timetable at the week starting `monday`. */
export function adminWeekHref(monday: CalendarDate): string {
	return `${ADMIN_PATH}?week=${calendarDateKey(monday)}`;
}
