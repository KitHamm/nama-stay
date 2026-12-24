import "server-only";
import type { prisma } from "@/lib/prisma";
import { lockOwnerDogs } from "@/lib/bookings/session-locks";

type LiveDogsDb = Pick<typeof prisma, "$queryRaw" | "dog">;

/**
 * Locks the owner's dogs among `dogIds` and reads the live ones (not removed), in list order. Take the session locks first.
 * The lock is held so a removal in another tab can't soft-delete a dog between this check and the insert. Dogs missing from
 * the result are the caller's to refuse.
 */
export async function lockLiveDogs(
	db: LiveDogsDb,
	scope: { demoSessionId: string; ownerUserId: string },
	dogIds: readonly string[],
): Promise<{ id: string; name: string }[]> {
	await lockOwnerDogs(db, scope, dogIds);
	return db.dog.findMany({
		where: { id: { in: [...dogIds] }, demoSessionId: scope.demoSessionId, ownerUserId: scope.ownerUserId, removedAt: null },
		orderBy: [{ createdAt: "asc" }, { id: "asc" }],
		select: { id: true, name: true },
	});
}
