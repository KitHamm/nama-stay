import bcrypt from "bcryptjs";
import { z } from "zod";
import { getClientIp, hashIp } from "@/lib/auth/client-ip";
import { TooManyAttempts } from "@/lib/auth/errors";
import { isSignInThrottled, lockSignInAttempts, recordFailedSignIn } from "@/lib/auth/login-throttle";
import { prisma } from "@/lib/prisma";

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
	// One transaction, locked per email and IP: the throttle check, the password compare and the failure record cannot
	// interleave with another attempt for the same email or IP (standards §6). A throttled attempt throws, so it rolls
	// back and records nothing.
	return prisma.$transaction(async (tx) => {
		await lockSignInAttempts(tx, email, ipHash);
		if (await isSignInThrottled(ipHash, email, tx)) throw new TooManyAttempts();
		const user = await tx.user.findUnique({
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
		if (!user || !valid) {
			await recordFailedSignIn(email, ipHash, tx);
			return null;
		}
		// The right password for a demo session that has expired is not a failed guess: it is not recorded, so it
		// can't use up the visitor's throttle. The same generic failure as a wrong password, with no record.
		if (user.demoSession.expiresAt.getTime() <= Date.now()) return null;
		return {
			id: user.id,
			email: user.email,
			name: user.name,
			role: user.role,
			demoSessionId: user.demoSession.id,
			demoExpiresAt: user.demoSession.expiresAt.getTime(),
		};
	});
}
