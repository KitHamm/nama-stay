import type { NextAuthConfig } from "next-auth";

// Provider-free half of the auth config, so proxy.ts doesn't bundle bcrypt or Prisma (§6).
export const authConfig = {
	pages: { signIn: "/sign-in" },
	// nginx always fronts the app in production.
	trustHost: true,
	session: { strategy: "jwt", maxAge: 60 * 60 * 24 },
	providers: [],
	callbacks: {
		// Safety net only: every page and action re-checks through the DAL. Public pages stay open.
		authorized({ auth, request }) {
			const path = request.nextUrl.pathname;
			const isProtected = /^\/(account|admin)(\/|$)/.test(path);
			return isProtected ? !!auth?.user : true;
		},
	},
} satisfies NextAuthConfig;
