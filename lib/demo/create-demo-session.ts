import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { cloneStudioTemplate, createRegularsAndBookings, createStarterDogs, markPastWeekAttendance } from "@/lib/studio/clone-template";

export const DEMO_LIFETIME_MS = 24 * 60 * 60 * 1000;
export const MAX_LIVE_DEMO_SESSIONS = 200;
export const MAX_DEMO_SESSIONS_PER_IP_PER_HOUR = 5;
const HOUR_MS = 60 * 60 * 1000;
const DEMO_EMAIL_DOMAIN = "nama-stay.demo";
const BCRYPT_COST = 12;
// Serialises demo creation so the cap and the hourly limit can't be overshot by concurrent requests (standards §5).
const CREATE_LOCK_KEY = 4826001;

export type DemoCredentials = { ownerEmail: string; adminEmail: string; password: string };

export type CreateDemoSessionResult =
	| { status: "created"; demoSessionId: string; credentials: DemoCredentials }
	| { status: "rate-limited"; retryInMinutes: number }
	| { status: "full" };

type DemoSessionDb = Pick<typeof prisma, "demoSession">;

/**
 * The refusal the hourly per-IP limit or the live cap gives, or null when a demo may be created. Run once without the
 * lock, before any hashing (a refused visitor costs no bcrypt work), and again inside the locked transaction, which is
 * the one that counts.
 */
async function refusalFor(db: DemoSessionDb, ipHash: string, now: Date): Promise<CreateDemoSessionResult | null> {
	const recent = await db.demoSession.findMany({
		where: { ipHash, createdAt: { gt: new Date(now.getTime() - HOUR_MS) } },
		orderBy: { createdAt: "asc" },
		select: { createdAt: true },
		take: MAX_DEMO_SESSIONS_PER_IP_PER_HOUR,
	});
	if (recent.length >= MAX_DEMO_SESSIONS_PER_IP_PER_HOUR) {
		// The limit frees up when the oldest of those leaves the hour.
		const freesAt = recent[0].createdAt.getTime() + HOUR_MS;
		return { status: "rate-limited", retryInMinutes: Math.max(1, Math.ceil((freesAt - now.getTime()) / 60_000)) };
	}
	const live = await db.demoSession.count({ where: { expiresAt: { gt: now } } });
	if (live >= MAX_LIVE_DEMO_SESSIONS) return { status: "full" };
	return null;
}

/**
 * Creates a demo session with its owner and admin logins: two emails, one random password shared by both (less to
 * forget), stored only as a bcrypt hash. Its studio is copied from the template in the same transaction. Refuses when
 * this IP created MAX_DEMO_SESSIONS_PER_IP_PER_HOUR in the last hour, or MAX_LIVE_DEMO_SESSIONS are live. The plain
 * password is returned once, for the visitor to save. The studio (including the past week's sessions), the owner's
 * starter dogs, the regulars' bookings and the past week's attendance are all created in the same transaction.
 */
export async function createDemoSession(ipHash: string, now: Date = new Date()): Promise<CreateDemoSessionResult> {
	// Lock-free pre-check: a refused visitor gets the answer without any bcrypt work. Not authoritative; see below.
	const early = await refusalFor(prisma, ipHash, now);
	if (early) return early;
	const code = randomBytes(5).toString("hex");
	const ownerEmail = `owner.${code}@${DEMO_EMAIL_DOMAIN}`;
	const adminEmail = `admin.${code}@${DEMO_EMAIL_DOMAIN}`;
	const password = randomBytes(12).toString("base64url");
	// Hashed before the transaction, so the lock is held only for the checks and inserts.
	const passwordHash = await bcrypt.hash(password, BCRYPT_COST);

	return prisma.$transaction(async (tx): Promise<CreateDemoSessionResult> => {
		await tx.$executeRaw`SELECT pg_advisory_xact_lock(${CREATE_LOCK_KEY}::bigint)`;
		// Re-checked under the lock: a concurrent creation may have taken the last place since the pre-check.
		const refused = await refusalFor(tx, ipHash, now);
		if (refused) return refused;
		const demoSession = await tx.demoSession.create({
			data: {
				ipHash,
				createdAt: now,
				expiresAt: new Date(now.getTime() + DEMO_LIFETIME_MS),
				users: {
					create: [
						{ email: ownerEmail, name: "Demo dog owner", role: "OWNER", passwordHash },
						{ email: adminEmail, name: "Demo studio admin", role: "ADMIN", passwordHash },
					],
				},
			},
			select: { id: true, users: { where: { role: "OWNER" }, select: { id: true } } },
		});
		// The visitor's private studio, in the same transaction: there is never a demo session without one.
		await cloneStudioTemplate(tx, demoSession.id, now);
		const ownerUserId = demoSession.users[0]?.id;
		// Created two lines up, so this can't happen; throwing rolls the whole demo back rather than leave it without dogs.
		if (!ownerUserId) throw new Error("Demo session was created without its owner login");
		await createStarterDogs(tx, demoSession.id, ownerUserId, now);
		// The studio regulars and their bookings, so a fresh timetable shows the fill plan.
		await createRegularsAndBookings(tx, demoSession.id, now);
		// The past week's attendance, so the admin's session pages show marks straight away.
		await markPastWeekAttendance(tx, demoSession.id, now);
		return { status: "created", demoSessionId: demoSession.id, credentials: { ownerEmail, adminEmail, password } };
	});
}
