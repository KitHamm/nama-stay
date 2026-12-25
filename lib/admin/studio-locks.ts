import "server-only";
import { revalidatePath } from "next/cache";
import { STUDIO_PATHS } from "@/lib/admin/paths";
import type { prisma } from "@/lib/prisma";

type LockDb = Pick<typeof prisma, "$executeRaw" | "$queryRaw">;

/**
 * Serialises one demo's studio writes (class types, slots, cancelling a session), so the caps, the cancelled-session limit,
 * the unique live name and the instructor clash
 * are checked and written with no other studio write in between (standards §5). Bookings and waitlist writes don't take it
 * either: they lock session rows only (lib/bookings/session-locks.ts). Those rows are the ones edits lock next, always in
 * this order (studio, then sessions by id), so the two can't deadlock.
 */
export async function lockStudio(db: LockDb, demoSessionId: string): Promise<void> {
	await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`studio:${demoSessionId}`}))`;
}

/** Locks a slot's upcoming sessions as bookSession does (FOR UPDATE), so a booking can't land between count and write. */
export async function lockUpcomingSlotSessions(db: LockDb, demoSessionId: string, weeklySlotId: string, now: Date): Promise<void> {
	await db.$queryRaw`SELECT 1 FROM "ClassSession" WHERE "demoSessionId" = ${demoSessionId} AND "weeklySlotId" = ${weeklySlotId} AND "startsAt" > ${now} ORDER BY id FOR UPDATE`;
}

/** The same for every upcoming weekly session of a class type. Specials keep their own length and capacity, so they aren't locked here. */
export async function lockUpcomingClassSessions(db: LockDb, demoSessionId: string, classTypeId: string, now: Date): Promise<void> {
	await db.$queryRaw`SELECT 1 FROM "ClassSession" WHERE "demoSessionId" = ${demoSessionId} AND "classTypeId" = ${classTypeId} AND "weeklySlotId" IS NOT NULL AND "startsAt" > ${now} ORDER BY id FOR UPDATE`;
}

/** Revalidates every page a studio write changes. */
export function revalidateStudio(): void {
	for (const path of STUDIO_PATHS) revalidatePath(path);
}
