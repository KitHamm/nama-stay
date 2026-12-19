import type { NextAuthConfig } from "next-auth";
import { needsAnySignIn, requiredRole, signInPath, signInReturnPath } from "@/lib/auth/landing";

// Provider-free half of the auth config, so proxy.ts doesn't bundle bcrypt or Prisma (§6).
export const authConfig = {
	pages: { signIn: "/sign-in" },
	// nginx always fronts the app in production.
	trustHost: true,
	session: { strategy: "jwt", maxAge: 60 * 60 * 24 },
	providers: [],
	callbacks: {
		// Here rather than in auth.ts so proxy.ts shares it. A demo session is dead at expiresAt, even before the jwt
		// callback has rewritten the cookie. Fail closed without throwing: no identity means no user.
		session({ session, token }) {
			if (token.demoExpired || (token.demoExpiresAt !== undefined && token.demoExpiresAt <= Date.now())) {
				return { expires: session.expires, demoExpired: true };
			}
			if (!token.userId || !token.role || !token.demoSessionId) return { expires: session.expires };
			session.user.id = token.userId;
			session.user.role = token.role;
			session.user.demoSessionId = token.demoSessionId;
			return session;
		},
		// Safety net only: every page and action re-checks through the DAL, including the role. Public pages stay open.
		authorized({ auth, request }) {
			const { pathname, search } = request.nextUrl;
			const role = requiredRole(pathname);
			if (!role && !needsAnySignIn(pathname)) return true;
			if (auth?.demoExpired) return Response.redirect(new URL("/sign-in?expired=1", request.url));
			if (auth?.user) return true;
			const next = `${pathname}${search}`;
			return Response.redirect(new URL(role ? signInPath(role, next) : signInReturnPath(next), request.url));
		},
	},
} satisfies NextAuthConfig;
