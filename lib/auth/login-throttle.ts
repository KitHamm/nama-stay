import { prisma, type LoginAttemptKind } from "@/lib/prisma";

export const THROTTLE_WINDOW_MS = 15 * 60 * 1000;
export const MAX_FAILED_SIGN_INS = 5;
// The switch is "rate limited like sign-in": same window and message, a higher limit because a visitor exploring
// both roles switches back and forth legitimately.
export const MAX_ROLE_SWITCHES = 10;

const windowStart = () => new Date(Date.now() - THROTTLE_WINDOW_MS);

/** True when the IP, or the email if given, has MAX_FAILED_SIGN_INS failed sign-ins in the window. */
export async function isSignInThrottled(ipHash: string, email?: string): Promise<boolean> {
	const since = windowStart();
	const [byIp, byEmail] = await Promise.all([
		prisma.loginAttempt.count({ where: { kind: "FAILED_SIGN_IN", ipHash, createdAt: { gt: since } } }),
		email ? prisma.loginAttempt.count({ where: { kind: "FAILED_SIGN_IN", email, createdAt: { gt: since } } }) : 0,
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

export const recordFailedSignIn = (email: string, ipHash: string) => record("FAILED_SIGN_IN", email, ipHash);
export const recordSwitch = (email: string, ipHash: string) => record("SWITCH", email, ipHash);

// Rows older than the window are never read again, so every write prunes them: the table stays small without a job.
async function record(kind: LoginAttemptKind, email: string, ipHash: string): Promise<void> {
	await prisma.$transaction([
		prisma.loginAttempt.deleteMany({ where: { createdAt: { lt: windowStart() } } }),
		prisma.loginAttempt.create({ data: { kind, email, ipHash } }),
	]);
}
