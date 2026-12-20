import { createLogger } from "@kithamm/logger";
import { prisma } from "@/lib/prisma";
import { toError } from "@/lib/to-error";

const log = createLogger("demoPurge");

// A demo is purged only once it has been expired this long, so a write that began just before expiry has finished.
export const PURGE_GRACE_MS = 60 * 60 * 1000;
// Demo sessions deleted per run at most. At most 200 demos are live, each for 24 hours, so 50 an hour keeps up; a
// backlog (after downtime) clears over later runs.
export const PURGE_BATCH_SIZE = 50;
// A run that keeps finding failing demos stops after this many candidate reads, so a long run of failures can't
// hold the request open. Each read skips the demos that already failed in this run, so newer expired demos behind
// them are still reached.
export const PURGE_MAX_ROUNDS = 5;

export type PurgeResult = { deleted: number; failed: number; remaining: boolean };

/**
 * Deletes up to PURGE_BATCH_SIZE demo sessions whose expiresAt is more than PURGE_GRACE_MS before `now`, oldest
 * expiresAt first. Each delete is one statement (its own transaction), and the database cascades it to everything the
 * demo owns. A demo already deleted by an overlapping run matches nothing and isn't counted. A failed delete is logged
 * with the demo's id, the demo is skipped for the rest of the run, and the batch is topped up from the next expired
 * demos (at most PURGE_MAX_ROUNDS reads). A failed read (the database is unreachable) throws.
 */
export async function purgeExpiredDemos(now: Date = new Date()): Promise<PurgeResult> {
	const cutoff = new Date(now.getTime() - PURGE_GRACE_MS);
	const failedIds: string[] = [];
	let deleted = 0;
	let failed = 0;
	let remaining = false;
	for (let round = 0; round < PURGE_MAX_ROUNDS; round += 1) {
		const need = PURGE_BATCH_SIZE - deleted;
		// One more than needed, to tell whether more remain without a second query.
		const candidates = await prisma.demoSession.findMany({
			where: { expiresAt: { lt: cutoff }, id: { notIn: failedIds } },
			orderBy: [{ expiresAt: "asc" }, { id: "asc" }],
			take: need + 1,
			select: { id: true },
		});
		for (const { id } of candidates.slice(0, need)) {
			try {
				// The expiry is re-checked in the delete itself, so the statement can only ever remove an eligible demo.
				const result = await prisma.demoSession.deleteMany({ where: { id, expiresAt: { lt: cutoff } } });
				deleted += result.count;
			} catch (error) {
				failed += 1;
				failedIds.push(id);
				log.error("Failed to delete expired demo session", { demoSessionId: id }, toError(error));
			}
		}
		// Every eligible demo that wasn't skipped as failed has been tried once this round.
		if (candidates.length <= need) {
			// A failed demo is still there, so more remain even when nothing else does.
			remaining = failed > 0;
			break;
		}
		remaining = true;
		if (deleted >= PURGE_BATCH_SIZE) break;
	}
	log.info("Purged expired demo sessions", { deleted, failed, remaining });
	return { deleted, failed, remaining };
}
