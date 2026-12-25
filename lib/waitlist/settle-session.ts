import "server-only";
import type { prisma } from "@/lib/prisma";
import { sessionName } from "@/lib/studio/session-name";
import { holdDeadline, planSettlement, WAITLIST_ORDER } from "@/lib/waitlist/waitlist-rules";

/** Spots one owner was offered, or lost, in one session with one deadline: one email. */
export type WaitlistNotice = {
	sessionId: string;
	ownerUserId: string;
	dogNames: string[];
	deadline: Date;
	className: string;
	instructorName: string;
	startsAt: Date;
	endsAt: Date;
};
export type WaitlistEvents = { offers: WaitlistNotice[]; lapses: WaitlistNotice[] };

type SettleDb = Pick<typeof prisma, "classSession" | "waitlistEntry">;

export function noWaitlistEvents(): WaitlistEvents {
	return { offers: [], lapses: [] };
}

/**
 * Ends the session's lapsed holds and holds every free spot for the next dogs in line. Call it inside a transaction that
 * already holds the session's lock (lockSessions), after the change that may have freed a spot. Send the returned events'
 * emails only after the commit. A session that has started or been cancelled is left alone: its waitlist is over.
 */
export async function settleSession(db: SettleDb, scope: { demoSessionId: string; sessionId: string; now: Date }): Promise<WaitlistEvents> {
	const { demoSessionId, sessionId, now } = scope;
	const session = await db.classSession.findFirst({
		where: { id: sessionId, demoSessionId, startsAt: { gt: now }, cancelledAt: null },
		select: {
			startsAt: true,
			endsAt: true,
			capacity: true,
			title: true,
			classType: { select: { name: true } },
			instructor: { select: { name: true } },
			_count: { select: { bookingDogs: true } },
			waitlistEntries: {
				orderBy: WAITLIST_ORDER,
				select: { id: true, ownerUserId: true, holdExpiresAt: true, dog: { select: { name: true } } },
			},
		},
	});
	if (!session || session.waitlistEntries.length === 0) return noWaitlistEvents();

	const { lapsed, offered } = planSettlement({
		capacity: session.capacity,
		bookedDogs: session._count.bookingDogs,
		entries: session.waitlistEntries,
		now,
	});
	if (lapsed.length > 0) {
		await db.waitlistEntry.deleteMany({ where: { id: { in: lapsed.map((entry) => entry.id) } } });
	}
	const deadline = holdDeadline(now, session.startsAt);
	if (offered.length > 0) {
		await db.waitlistEntry.updateMany({
			where: { id: { in: offered.map((entry) => entry.id) } },
			data: { holdExpiresAt: deadline },
		});
	}

	const notice = (ownerUserId: string, dogName: string, noticeDeadline: Date): WaitlistNotice => ({
		sessionId,
		ownerUserId,
		dogNames: [dogName],
		deadline: noticeDeadline,
		className: sessionName(session),
		instructorName: session.instructor.name,
		startsAt: session.startsAt,
		endsAt: session.endsAt,
	});
	const offers = groupNotices(offered.map((entry) => notice(entry.ownerUserId, entry.dog.name, deadline)));
	const lapses = groupNotices(lapsed.map((entry) => notice(entry.ownerUserId, entry.dog.name, entry.holdExpiresAt ?? deadline)));
	return { offers, lapses };
}

/** settleSession for several locked sessions, one after another. */
export async function settleSessions(
	db: SettleDb,
	scope: { demoSessionId: string; sessionIds: readonly string[]; now: Date },
): Promise<WaitlistEvents> {
	if (scope.sessionIds.length === 0) return noWaitlistEvents();
	const withEntries = await db.classSession.findMany({
		where: { id: { in: [...scope.sessionIds] }, demoSessionId: scope.demoSessionId, waitlistEntries: { some: {} } },
		orderBy: { id: "asc" },
		select: { id: true },
	});
	const events = noWaitlistEvents();
	// One transaction, so the sessions run one after another, not in parallel.
	for (const session of withEntries) {
		const one = await settleSession(db, { demoSessionId: scope.demoSessionId, sessionId: session.id, now: scope.now });
		events.offers.push(...one.offers);
		events.lapses.push(...one.lapses);
	}
	return events;
}

/**
 * Merges one owner's dogs that share a deadline into one notice, keeping line order. The notices arrive in line order, so
 * the first dog of a group is the first in line.
 */
function groupNotices(notices: WaitlistNotice[]): WaitlistNotice[] {
	const groups = new Map<string, WaitlistNotice>();
	for (const item of notices) {
		const key = `${item.ownerUserId}|${item.deadline.getTime()}`;
		const existing = groups.get(key);
		if (existing) existing.dogNames.push(...item.dogNames);
		else groups.set(key, item);
	}
	return [...groups.values()];
}
