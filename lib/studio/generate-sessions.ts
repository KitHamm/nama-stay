import type { Weekday } from "@/lib/prisma";
import { addCalendarDays, dayOfWeek, formatLondonTime, londonDateOf, londonWallClockToUtc } from "@/lib/dates/london-time";

/** How far ahead sessions are generated, in days. A demo lives 24 hours, so they are never topped up. */
export const SESSION_HORIZON_DAYS = 28;

const MINUTE_MS = 60_000;

const WEEKDAY_NUMBER: Record<Weekday, number> = {
	SUNDAY: 0,
	MONDAY: 1,
	TUESDAY: 2,
	WEDNESDAY: 3,
	THURSDAY: 4,
	FRIDAY: 5,
	SATURDAY: 6,
};

/** What generation needs from a slot. Template slots and database rows both fit. */
export type SlotForGeneration = { weekday: Weekday; startTime: string; durationMinutes: number };

export type Occurrence<S extends SlotForGeneration> = { slot: S; startsAt: Date; endsAt: Date };

/** How far back demo creation seeds sessions, in days. */
export const PAST_WEEK_DAYS = 7;

/**
 * Each slot's one occurrence in the PAST_WEEK_DAYS before `now`: started at or before `now`, and after the same London
 * wall-clock moment PAST_WEEK_DAYS days earlier. The mirror of generateOccurrences: day -7 counts only when today's
 * occurrence hasn't started, so every slot has exactly one. Sorted by start time, then slot order.
 */
export function generatePastWeekOccurrences<S extends SlotForGeneration>(slots: readonly S[], now: Date): Occurrence<S>[] {
	const today = londonDateOf(now);
	const occurrences: Occurrence<S>[] = [];
	for (let offset = -PAST_WEEK_DAYS; offset <= 0; offset++) {
		const date = addCalendarDays(today, offset);
		const weekday = dayOfWeek(date);
		for (const slot of slots) {
			if (WEEKDAY_NUMBER[slot.weekday] !== weekday) continue;
			const startsAt = londonWallClockToUtc(date, slot.startTime);
			// Not started yet: only possible today. Its past-week occurrence is the one on day -7.
			if (startsAt.getTime() > now.getTime()) continue;
			if (offset === -PAST_WEEK_DAYS && londonWallClockToUtc(today, slot.startTime).getTime() <= now.getTime()) continue;
			occurrences.push({ slot, startsAt, endsAt: new Date(startsAt.getTime() + slot.durationMinutes * MINUTE_MS) });
		}
	}
	return occurrences.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
}

/**
 * A slot's occurrences in the demo's own window (the 28 days from `windowStart`, the demo's creation) that start after
 * `now`. Admin edits use it, so a new or moved slot fills the same window demo creation did.
 */
export function upcomingOccurrences<S extends SlotForGeneration>(slot: S, windowStart: Date, now: Date): Occurrence<S>[] {
	return generateOccurrences([slot], windowStart).filter((o) => o.startsAt.getTime() > now.getTime());
}

/**
 * Every dated occurrence of the weekly slots from `now` (exclusive) to the same London wall-clock moment
 * SESSION_HORIZON_DAYS days later (exclusive), sorted by start time, then by slot order. A slot that has already started
 * today is skipped and its occurrence on day 28 is included instead, so each slot has exactly four, whatever the clocks
 * do. Start times are London wall clock converted to UTC per date, so they stay right across a clock change.
 */
export function generateOccurrences<S extends SlotForGeneration>(slots: readonly S[], now: Date): Occurrence<S>[] {
	const today = londonDateOf(now);
	const occurrences: Occurrence<S>[] = [];
	for (let offset = 0; offset <= SESSION_HORIZON_DAYS; offset++) {
		const date = addCalendarDays(today, offset);
		const weekday = dayOfWeek(date);
		for (const slot of slots) {
			if (WEEKDAY_NUMBER[slot.weekday] !== weekday) continue;
			const startsAt = londonWallClockToUtc(date, slot.startTime);
			// Already started: only possible today.
			if (startsAt.getTime() <= now.getTime()) continue;
			// Day 28 is the same weekday as today. Its occurrence is inside the window only if today's has already started.
			if (offset === SESSION_HORIZON_DAYS && londonWallClockToUtc(today, slot.startTime).getTime() > now.getTime()) continue;
			occurrences.push({ slot, startsAt, endsAt: new Date(startsAt.getTime() + slot.durationMinutes * MINUTE_MS) });
		}
	}
	// Array.prototype.sort is stable, so occurrences at the same time keep their slot order.
	return occurrences.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
}

/**
 * The last start in a demo's window: the London wall-clock minute of `windowStart`, SESSION_HORIZON_DAYS days later. The same
 * bound generateOccurrences holds the weekly sessions to.
 */
export function sessionWindowEnd(windowStart: Date): Date {
	return londonWallClockToUtc(addCalendarDays(londonDateOf(windowStart), SESSION_HORIZON_DAYS), formatLondonTime(windowStart));
}

/**
 * A template special's one date: its weekday in the 8 to 14 days ahead of `now`. Always past the timetable's seven days, so it
 * shows in the Special sessions section and not yet in the week.
 */
export function templateSpecialOccurrence<S extends SlotForGeneration>(special: S, now: Date): Occurrence<S> {
	const today = londonDateOf(now);
	// 1 to 7 days to the next one (today's weekday counts as 7), and then a week more.
	const toNext = (WEEKDAY_NUMBER[special.weekday] - dayOfWeek(today) + 7) % 7 || 7;
	const startsAt = londonWallClockToUtc(addCalendarDays(today, toNext + 7), special.startTime);
	return { slot: special, startsAt, endsAt: new Date(startsAt.getTime() + special.durationMinutes * MINUTE_MS) };
}
