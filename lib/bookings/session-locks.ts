import "server-only";
import type { prisma } from "@/lib/prisma";

// Every write takes its locks in one order, so no two can deadlock: the studio lock (admin edits only, lib/admin/
// studio-locks.ts), then session rows by id, then dog rows by id.

type LockDb = Pick<typeof prisma, "$queryRaw">;

/**
 * Locks these sessions of the demo. Bookings, cancels, waitlist writes and the hold job on one session then run one at
 * a time.
 */
export async function lockSessions(db: LockDb, demoSessionId: string, sessionIds: readonly string[]): Promise<void> {
	if (sessionIds.length === 0) return;
	await db.$queryRaw`SELECT 1 FROM "ClassSession" WHERE id = ANY(${[...sessionIds]}) AND "demoSessionId" = ${demoSessionId} ORDER BY id FOR UPDATE`;
}

/** Locks the owner's dogs among `dogIds`. Take the session locks first. */
export async function lockOwnerDogs(
	db: LockDb,
	scope: { demoSessionId: string; ownerUserId: string },
	dogIds: readonly string[],
): Promise<void> {
	await db.$queryRaw`SELECT 1 FROM "Dog" WHERE id = ANY(${[...dogIds]}) AND "demoSessionId" = ${scope.demoSessionId} AND "ownerUserId" = ${scope.ownerUserId} ORDER BY id FOR UPDATE`;
}
