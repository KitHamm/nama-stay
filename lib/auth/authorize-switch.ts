import { getToken } from "next-auth/jwt";
import { getClientIp, hashIp } from "@/lib/auth/client-ip";
import { TooManyAttempts } from "@/lib/auth/errors";
import { isSwitchThrottled, recordSwitch } from "@/lib/auth/login-throttle";
import { prisma } from "@/lib/prisma";

/**
 * The "demo-switch" provider's authorize: signs the visitor in as the other login of their own demo session, with no
 * password. Who they are comes from their signed session cookie and the target from the database, never from the
 * request body, so even a direct POST to /api/auth/callback/demo-switch can only reach the caller's own other login.
 * Rate limited like sign-in.
 */
export async function authorizeSwitch(_raw: unknown, request?: Request) {
	if (!request) return null;
	const secret = process.env.AUTH_SECRET;
	if (!secret) throw new Error("AUTH_SECRET is not set");
	// Auth.js names the cookie with a __Secure- prefix on https, so the decoder has to know which one to read.
	const token = await getToken({ req: request, secret, secureCookie: new URL(request.url).protocol === "https:" });
	if (!token?.userId) return null;
	const current = await prisma.user.findUnique({
		where: { id: token.userId },
		select: {
			email: true,
			role: true,
			demoSession: { select: { id: true, expiresAt: true, users: { select: { id: true, email: true, name: true, role: true } } } },
		},
	});
	if (!current || current.demoSession.expiresAt.getTime() <= Date.now()) return null;
	const target = current.demoSession.users.find((user) => user.role !== current.role);
	if (!target) return null;
	const ipHash = hashIp(getClientIp(request.headers));
	if (await isSwitchThrottled(ipHash, [current.email, target.email])) throw new TooManyAttempts();
	await recordSwitch(target.email, ipHash);
	return {
		id: target.id,
		email: target.email,
		name: target.name,
		role: target.role,
		demoSessionId: current.demoSession.id,
		demoExpiresAt: current.demoSession.expiresAt.getTime(),
	};
}
