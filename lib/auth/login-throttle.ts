import type { Prisma } from "@/generated/client/client";
import { prisma, type LoginAttemptKind } from "@/lib/prisma";

export const THROTTLE_WINDOW_MS = 15 * 60 * 1000;
export const MAX_FAILED_SIGN_INS = 5;
// The switch is "rate limited like sign-in": same window and message, a higher limit because a visitor exploring
// both roles switches back and forth legitimately.
export const MAX_ROLE_SWITCHES = 10;
// Contact form sends: per demo session and per IP, same window. Each send can add two inbox messages, so this also
// bounds how many older messages a burst can push past the inbox cap.
export const MAX_CONTACT_SENDS = 5;

// The prisma client, or the client of a transaction the caller holds (see lockSignInAttempts).
type Db = Prisma.TransactionClient;

const windowStart = () => new Date(Date.now() - THROTTLE_WINDOW_MS);

/**
 * Holds a transaction-scoped lock on this email and this IP, so a sign-in attempt's throttle check and failure record
 * run one at a time per email and per IP: parallel wrong passwords can't all pass the count before any of them is
 * recorded (standards §6). Taken in a fixed order so two attempts can't deadlock.
 */
export async function lockSignInAttempts(db: Db, email: string, ipHash: string): Promise<void> {
	await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`email:${email}`}))`;
	await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`ip:${ipHash}`}))`;
}

/** True when the IP, or the email if given, has MAX_FAILED_SIGN_INS failed sign-ins in the window. */
export async function isSignInThrottled(ipHash: string, email?: string, db: Db = prisma): Promise<boolean> {
	const since = windowStart();
	const [byIp, byEmail] = await Promise.all([
		db.loginAttempt.count({ where: { kind: "FAILED_SIGN_IN", ipHash, createdAt: { gt: since } } }),
		email ? db.loginAttempt.count({ where: { kind: "FAILED_SIGN_IN", email, createdAt: { gt: since } } }) : 0,
	]);
	return byIp >= MAX_FAILED_SIGN_INS || byEmail >= MAX_FAILED_SIGN_INS;
}

/** True when this IP or either login of the demo session has MAX_ROLE_SWITCHES switches in the window. */
export async function isSwitchThrottled(ipHash: string, emails: string[]): Promise<boolean> {
	const count = await prisma.loginAttempt.count({
		where: { kind: "SWITCH", createdAt: { gt: windowStart() }, OR: [{ ipHash }, { email: { in: emails } }] },
	});
	return count >= MAX_ROLE_SWITCHES;
}

export const recordFailedSignIn = (email: string, ipHash: string, db: Db = prisma) => record("FAILED_SIGN_IN", { email }, ipHash, db);
export const recordSwitch = (email: string, ipHash: string) => record("SWITCH", { email }, ipHash, prisma);

// Sign-in and switch rows are counted by email; contact rows by demo session.
type AttemptOwner = { email: string } | { demoSessionId: string };

// Rows older than the window are never read again, so every write prunes them: the table stays small without a job.
// Run in order, so inside a caller's transaction the prune and the insert commit together. Returns the new row's id,
// so a caller can delete its own row later (see authorize).
async function record(kind: LoginAttemptKind, owner: AttemptOwner, ipHash: string, db: Db): Promise<string> {
	await db.loginAttempt.deleteMany({ where: { createdAt: { lt: windowStart() } } });
	const row = await db.loginAttempt.create({ data: { kind, ipHash, ...owner }, select: { id: true } });
	return row.id;
}

/**
 * Counts one contact form send against the demo session and the IP: true when the send may go ahead (and is now
 * recorded), false when either already has MAX_CONTACT_SENDS in the window (nothing recorded). The check and the record
 * run in one transaction under advisory locks on both (standards §5), so parallel submits count each other. Locked in a
 * fixed order, demo session then IP, so two sends can't deadlock; the key prefixes keep these apart from sign-in's locks.
 */
export async function claimContactSend(demoSessionId: string, ipHash: string): Promise<boolean> {
	return prisma.$transaction(async (tx) => {
		await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`contact-demo:${demoSessionId}`}))`;
		await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`contact-ip:${ipHash}`}))`;
		const since = windowStart();
		const byDemo = await tx.loginAttempt.count({
			where: { kind: "CONTACT_SEND", demoSessionId, createdAt: { gt: since } },
		});
		const byIp = await tx.loginAttempt.count({ where: { kind: "CONTACT_SEND", ipHash, createdAt: { gt: since } } });
		if (byDemo >= MAX_CONTACT_SENDS || byIp >= MAX_CONTACT_SENDS) return false;
		await record("CONTACT_SEND", { demoSessionId }, ipHash, tx);
		return true;
	});
}
