import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { authConfig } from "@/auth.config";
import { authorize } from "@/lib/auth/authorize";
import { prisma } from "@/lib/prisma";

// How long a signed-in token is trusted before the user is looked up again (a deleted user or a changed role).
const RECHECK_MS = 5 * 60 * 1000;

// Scaffold only: the demo-auth feature adds login throttling, the one-click demo logins and the
// per-visitor sandbox owners (standards §6).
export const { handlers, auth, signIn, signOut } = NextAuth({
	...authConfig,
	providers: [Credentials({ authorize })],
	callbacks: {
		...authConfig.callbacks,
		async jwt({ token, user }) {
			if (user) {
				token.userId = user.id;
				token.role = user.role;
				token.checkedAt = Date.now();
				return token;
			}
			// No identity left in the token: sign out. Returning null makes Auth.js clear the session.
			if (!token.userId || !token.role) return null;
			if (Date.now() - (token.checkedAt ?? 0) < RECHECK_MS) return token;
			const current = await prisma.user.findUnique({ where: { id: token.userId }, select: { role: true } });
			// The account was deleted: sign out.
			if (!current) return null;
			token.role = current.role;
			token.checkedAt = Date.now();
			return token;
		},
		session({ session, token }) {
			// Fail closed without throwing: no identity means no user in the session, so auth() reads as signed out.
			if (!token.userId || !token.role) return { expires: session.expires };
			session.user.id = token.userId;
			session.user.role = token.role;
			return session;
		},
	},
});
