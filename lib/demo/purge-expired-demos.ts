import { createLogger } from "@kithamm/logger";
import { prisma } from "@/lib/prisma";
import { toError } from "@/lib/to-error";

const log = createLogger("demoPurge");

// A demo is purged only once it has been expired this long, so a write that began just before expiry has finished.
export const PURGE_GRACE_MS = 60 * 60 * 1000;
// Demo sessions deleted per run at most. At most 200 demos are live, each for 24 hours, so 50 an hour keeps up; a
// backlog (after downtime) clears over later runs.
export const PURGE_BATCH_SIZE = 50;

export type PurgeResult = { deleted: number; failed: number; remaining: boolean };

/**
 * Deletes up to PURGE_BATCH_SIZE demo sessions whose expiresAt is more than PURGE_GRACE_MS before `now`, oldest
 * expiresAt first. Each delete is one statement (its own transaction), and the database cascades it to everything the
 * demo owns. A demo already deleted by an overlapping run matches nothing and isn't counted. A failed delete is logged
 * with the demo's id and the run carries on. A failed read (the database is unreachable) throws.
 */
export async function purgeExpiredDemos(now: Date = new Date()): Promise<PurgeResult> {
	const cutoff = new Date(now.getTime() - PURGE_GRACE_MS);
	// One more than the batch, to tell whether more remain without a second query.
	const candidates = await prisma.demoSession.findMany({
		where: { expiresAt: { lt: cutoff } },
		orderBy: [{ expiresAt: "asc" }, { id: "asc" }],
		take: PURGE_BATCH_SIZE + 1,
		select: { id: true },
	});
	let deleted = 0;
	let failed = 0;
	for (const { id } of candidates.slice(0, PURGE_BATCH_SIZE)) {
		try {
			// The expiry is re-checked in the delete itself, so the statement can only ever remove an eligible demo.
			const result = await prisma.demoSession.deleteMany({ where: { id, expiresAt: { lt: cutoff } } });
			deleted += result.count;
		} catch (error) {
			failed += 1;
			log.error("Failed to delete expired demo session", { demoSessionId: id }, toError(error));
		}
	}
	// A failed demo is still there, so more remain even when the batch wasn't full.
	const remaining = candidates.length > PURGE_BATCH_SIZE || failed > 0;
	log.info("Purged expired demo sessions", { deleted, failed, remaining });
	return { deleted, failed, remaining };
}
