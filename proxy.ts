import NextAuth from "next-auth";
import { authConfig } from "@/auth.config";

// Provider-free instance: a safety net that redirects early. The DAL is the real authorization boundary (§6).
const { auth } = NextAuth(authConfig);
export { auth as proxy };

export const config = {
	matcher: [
		{
			// Exclude NextAuth's own routes, machine-to-machine routes with their own auth (the maintenance purge), Next
				// internals and static files.
			source: "/((?!api/auth|api/maintenance|_next/static|_next/image|.*\\.(?:ico|png|jpg|jpeg|gif|webp|svg|avif|txt|xml)$).*)",
			// Skip link prefetches. The auth wrapper re-sets the session cookie on every response it handles, so a prefetch
			// sent before a demo role switch could finish after it and put the old role's cookie back. Pages and actions
			// still check through the DAL, so a prefetched page is never an authorization gap.
			missing: [{ type: "header", key: "next-router-prefetch" }],
		},
	],
};
