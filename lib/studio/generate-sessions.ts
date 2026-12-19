import type { Weekday } from "@/lib/prisma";
import { addCalendarDays, dayOfWeek, londonDateOf, londonWallClockToUtc } from "@/lib/dates/london-time";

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
