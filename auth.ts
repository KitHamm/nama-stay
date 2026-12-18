import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { authConfig } from "@/auth.config";
import { authorize } from "@/lib/auth/authorize";
import { authorizeSwitch } from "@/lib/auth/authorize-switch";
import { prisma } from "@/lib/prisma";

// How long a signed-in token is trusted before the user and their demo session are looked up again (a deleted user,
// a changed role or a demo session that has expired). Expiry itself is also checked on every request from the token.
const RECHECK_MS = 5 * 60 * 1000;

// Credentials sign-in (email and password) and the demo role switch. Every login belongs to a demo session.
export const { handlers, auth, signIn, signOut } = NextAuth({
	...authConfig,
	providers: [
		Credentials({ authorize }),
		Credentials({ id: "demo-switch", name: "Demo role switch", authorize: authorizeSwitch }),
	],
	callbacks: {
		...authConfig.callbacks,
		async jwt({ token, user }) {
			if (user) {
				// authorize always returns these; anything else is not a login of ours.
				if (!user.id || !user.role || !user.demoSessionId || !user.demoExpiresAt) return null;
				token.userId = user.id;
				token.role = user.role;
				token.demoSessionId = user.demoSessionId;
				token.demoExpiresAt = user.demoExpiresAt;
				token.checkedAt = Date.now();
				return token;
			}
			// Signed out because the demo expired: it stays that way until the next sign-in, so pages can say why.
			if (token.demoExpired) return token;
			// No identity left in the token: sign out. Returning null makes Auth.js clear the session.
			if (!token.userId || !token.role || !token.demoSessionId || !token.demoExpiresAt) return null;
			// Checked on every request from the token alone, so the demo is dead at expiresAt, not up to RECHECK_MS later.
			if (token.demoExpiresAt <= Date.now()) return { demoExpired: true };
			if (Date.now() - (token.checkedAt ?? 0) < RECHECK_MS) return token;
			const current = await prisma.user.findUnique({
				where: { id: token.userId },
				select: { role: true, demoSession: { select: { expiresAt: true } } },
			});
			// The account was deleted: sign out.
			if (!current) return null;
			if (current.demoSession.expiresAt.getTime() <= Date.now()) return { demoExpired: true };
			token.role = current.role;
			token.demoExpiresAt = current.demoSession.expiresAt.getTime();
			token.checkedAt = Date.now();
			return token;
		},
	},
});
