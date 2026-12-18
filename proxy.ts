import NextAuth from "next-auth";
import { authConfig } from "@/auth.config";

// Provider-free instance: a safety net that redirects early. The DAL is the real authorization boundary (§6).
const { auth } = NextAuth(authConfig);
export { auth as proxy };

export const config = {
	// Exclude NextAuth's own routes, Next internals and static files.
	matcher: ["/((?!api/auth|_next/static|_next/image|.*\\.(?:ico|png|jpg|jpeg|gif|webp|svg|avif|txt|xml)$).*)"],
};
