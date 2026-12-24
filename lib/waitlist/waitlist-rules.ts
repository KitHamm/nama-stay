import { spotsLeft } from "@/lib/studio/timetable";

// The waitlist's rules and failure messages. Pure: the settling, the actions and the pages all read them from here.

/** How long a freed spot is held for the next dog in line. */
export const HOLD_MS = 2 * 60 * 60 * 1000;

/**
 * The held-spot filter for a waitlist entry: one with a deadline is a held spot, past or not. Every count of taken spots
 * uses it, so a held spot is counted the same way everywhere.
 */
export const HELD_SPOT_WHERE = { holdExpiresAt: { not: null } } as const;

export const WAITLIST_JOIN_FAILED_MESSAGE = "We could not add your dogs to the waitlist. Try again in a moment.";
export const WAITLIST_LEAVE_FAILED_MESSAGE = "We could not remove your dog from the waitlist. Try again in a moment.";
export const HOLD_DECLINE_FAILED_MESSAGE = "We could not give up the spot. Try again in a moment.";

/** The line's order. Dogs that joined together share joinedAt and follow the dog lists' order (createdAt, then id). */
export const WAITLIST_ORDER: ({ joinedAt: "asc" } | { dog: { createdAt: "asc" } } | { dogId: "asc" })[] = [
	{ joinedAt: "asc" },
	{ dog: { createdAt: "asc" } },
	{ dogId: "asc" },
];

/** Two hours from now, or the session's start if that is sooner. */
export function holdDeadline(now: Date, startsAt: Date): Date {
	return new Date(Math.min(now.getTime() + HOLD_MS, startsAt.getTime()));
}

/** An owner's dog's place on a session's waitlist. */
export type OwnerPlace = { kind: "waiting" } | { kind: "held"; until: Date };

/** The place an entry gives its owner now. None once a hold is past its deadline, even before the job deletes it. */
export function ownerPlaceOf(entry: { holdExpiresAt: Date | null }, now: Date): OwnerPlace | undefined {
	if (entry.holdExpiresAt === null) return { kind: "waiting" };
	return entry.holdExpiresAt.getTime() > now.getTime() ? { kind: "held", until: entry.holdExpiresAt } : undefined;
}

/** The one state a timetable card shows for all of an owner's entries in a session: a hold wins over waiting. */
export function strongestPlace(entries: readonly { holdExpiresAt: Date | null }[], now: Date): OwnerPlace["kind"] | undefined {
	const kinds = entries.map((entry) => ownerPlaceOf(entry, now)?.kind);
	return kinds.includes("held") ? "held" : kinds.includes("waiting") ? "waiting" : undefined;
}

/**
 * What settling a session does. `entries` are in line order. Lapsed holds end; the spots then free (capacity minus booked
 * dogs minus live holds) go to the first waiting dogs.
 */
export function planSettlement<E extends { holdExpiresAt: Date | null }>(input: {
	capacity: number;
	bookedDogs: number;
	entries: readonly E[];
	now: Date;
}): { lapsed: E[]; offered: E[] } {
	const { capacity, bookedDogs, entries, now } = input;
	const holds = entries.filter((entry) => entry.holdExpiresAt !== null);
	const live = holds.filter((entry) => ownerPlaceOf(entry, now) !== undefined);
	const waiting = entries.filter((entry) => entry.holdExpiresAt === null);
	return {
		lapsed: holds.filter((entry) => !live.includes(entry)),
		offered: waiting.slice(0, spotsLeft(capacity, bookedDogs + live.length)),
	};
}
