import bcrypt from "bcryptjs";
import { z } from "zod";
import { getClientIp, hashIp } from "@/lib/auth/client-ip";
import { TooManyAttempts } from "@/lib/auth/errors";
import { isSignInThrottled, lockSignInAttempts, recordFailedSignIn } from "@/lib/auth/login-throttle";
import { createLogger } from "@kithamm/logger";
import { toError } from "@/lib/to-error";
import { prisma } from "@/lib/prisma";

const log = createLogger("authorize");

export const credentialsSchema = z.object({
	email: z.string().trim().max(254).toLowerCase().email(),
	password: z.string().min(1).max(128),
});

// Compared against when the email is unknown, so a missing account costs the same time as a wrong password.
const DUMMY_HASH = "$2b$12$CwTycUXWue0Thq9StjUM0uJ8a8zMZkGZ1v2C5W8L0w0Yy8mX0nq6e";

/**
 * Credentials provider's authorize: the user to sign in, or null for bad input, a wrong login or an expired demo
 * session. Throws TooManyAttempts when the email or IP is throttled. The throttle lives here, not in the sign-in
 * action, because Auth.js also serves /api/auth/callback/credentials directly (standards §6). `request` is optional
 * only so it can be called without one; Auth.js always passes it.
 */
export async function authorize(raw: unknown, request?: Request) {
	const parsed = credentialsSchema.safeParse(raw);
	if (!parsed.success) return null;
	const { email, password } = parsed.data;
	const ipHash = hashIp(getClientIp(request?.headers));
	// A short transaction, locked per email and IP (standards §6): the throttle check and the failure record of each
	// attempt run one at a time per email and per IP, so parallel attempts count each other before they compare. The
	// attempt is recorded as a failure up front, so the slow bcrypt compare below runs outside the transaction and holds
	// no connection or lock. A throttled attempt throws, so it rolls back and records nothing.
	const attemptId = await prisma.$transaction(async (tx) => {
		await lockSignInAttempts(tx, email, ipHash);
		if (await isSignInThrottled(ipHash, email, tx)) throw new TooManyAttempts();
		return recordFailedSignIn(email, ipHash, tx);
	});
	const user = await prisma.user.findUnique({
		where: { email },
		select: {
			id: true,
			email: true,
			name: true,
			role: true,
			passwordHash: true,
			demoSession: { select: { id: true, expiresAt: true } },
		},
	});
	const valid = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
	// A wrong login keeps the failure recorded up front.
	if (!user || !valid) return null;
	// The right password is not a failed guess, whether or not its demo session has expired (feedback #6), so the row
	// recorded up front is removed again. It can't use up the visitor's throttle.
	// A failing delete (a database blip) must not fail a correct sign-in: the stray row is the lesser harm (feedback #9).
	try {
		await prisma.loginAttempt.deleteMany({ where: { id: attemptId } });
	} catch (error) {
		log.error("Could not remove the failed-attempt row after a correct password", {}, toError(error));
	}
	// A demo session is dead at expiresAt: the same generic failure as a wrong password, with no record.
	if (user.demoSession.expiresAt.getTime() <= Date.now()) return null;
	return {
		id: user.id,
		email: user.email,
		name: user.name,
		role: user.role,
		demoSessionId: user.demoSession.id,
		demoExpiresAt: user.demoSession.expiresAt.getTime(),
	};
}
