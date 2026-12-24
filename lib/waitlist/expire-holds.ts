import "server-only";
import { createLogger } from "@kithamm/logger";
import { lockSessions } from "@/lib/bookings/session-locks";
import { prisma } from "@/lib/prisma";
import { toError } from "@/lib/to-error";
import { sendWaitlistEmails } from "@/lib/waitlist/send-waitlist-emails";
import { settleSession } from "@/lib/waitlist/settle-session";

const log = createLogger("holdExpiry");

// Sessions settled per run at most. A backlog (after downtime) clears over later runs, soonest session first.
export const EXPIRE_BATCH_SIZE = 100;
export type ExpireHoldsResult = { settled: number; failed: number; remaining: boolean };

/**
 * Ends lapsed holds in live demos' upcoming sessions and passes each spot on. A failed read throws. An overlapping run is
 * harmless: the session lock makes it wait, and it then finds nothing lapsed. `now` only chooses the sessions; each is
 * settled at the time its lock is held.
 */
export async function expireHolds(now: Date = new Date()): Promise<ExpireHoldsResult> {
	// One more than the batch, to tell whether more remain without a second query.
	const candidates = await prisma.classSession.findMany({
		where: {
			startsAt: { gt: now },
			cancelledAt: null,
			demoSession: { expiresAt: { gt: now } },
			waitlistEntries: { some: { holdExpiresAt: { lte: now } } },
		},
		orderBy: [{ startsAt: "asc" }, { id: "asc" }],
		take: EXPIRE_BATCH_SIZE + 1,
		select: { id: true, demoSessionId: true },
	});
	let settled = 0;
	let failed = 0;
	for (const session of candidates.slice(0, EXPIRE_BATCH_SIZE)) {
		try {
			const events = await prisma.$transaction(async (tx) => {
				await lockSessions(tx, session.demoSessionId, [session.id]);
				// Read after the lock, not at the run's start: a slow run would otherwise offer less than two hours, or offer a spot
				// in a session that has started since.
				return settleSession(tx, { demoSessionId: session.demoSessionId, sessionId: session.id, now: new Date() });
			});
			await sendWaitlistEmails(session.demoSessionId, events);
			settled += 1;
		} catch (error) {
			// The next run retries it: the hold is still lapsed.
			failed += 1;
			log.error("Failed to end lapsed holds", { sessionId: session.id }, toError(error));
		}
	}
	const remaining = candidates.length > EXPIRE_BATCH_SIZE || failed > 0;
	log.info("Ended lapsed holds", { settled, failed, remaining });
	return { settled, failed, remaining };
}
