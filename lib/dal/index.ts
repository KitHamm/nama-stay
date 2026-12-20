import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { err, type ResponseError } from "@kithamm/action-response";
import { auth } from "@/auth";
import { signInPath, signInReturnPath } from "@/lib/auth/landing";
import { DEMO_EXPIRED_MESSAGE } from "@/lib/auth/messages";
import type { Role } from "@/lib/prisma";

// One auth() lookup per request, however many helpers call it.
const getSession = cache(() => auth());

const EXPIRED_SIGN_IN = "/sign-in?expired=1";

export function isDalError(value: unknown): value is ResponseError {
	return typeof value === "object" && value !== null && "ok" in value && value.ok === false;
}

async function requireRole(role: Role | null) {
	const session = await getSession();
	if (session?.demoExpired) return err(DEMO_EXPIRED_MESSAGE, "EXPIRED");
	if (!session?.user) return err("You must be signed in.", "NOT_AUTHORIZED");
	if (role && session.user.role !== role) return err("You don't have access to that.", "FORBIDDEN");
	return session;
}

/**
 * For Server Actions: returns the session, or an ActionResponse error to return directly. Scope every query by
 * session.user.demoSessionId.
 */
export const requireUser = () => requireRole(null);
export const requireAdmin = () => requireRole("ADMIN");
export const requireOwner = () => requireRole("OWNER");

/** For pages any role may open: redirects to sign-in, with a way back to `path` when given, instead of returning an error. */
export async function requireUserPage(path?: string) {
	const session = await requireUser();
	if (!isDalError(session)) return session;
	if (session.code === "EXPIRED") redirect(EXPIRED_SIGN_IN);
	redirect(path ? signInReturnPath(path) : "/sign-in");
}

/** For a page that needs `role`: signed out or the wrong role goes to sign-in with the notice and a way back to `path`. */
async function requireRolePage(role: Role, path: string) {
	const session = await requireRole(role);
	if (!isDalError(session)) return session;
	if (session.code === "EXPIRED") redirect(EXPIRED_SIGN_IN);
	redirect(signInPath(role, path));
}

export const requireOwnerPage = (path: string) => requireRolePage("OWNER", path);
export const requireAdminPage = (path: string) => requireRolePage("ADMIN", path);

/** For shared UI such as the header: who is signed in, or null. Never redirects. */
// Cached per request like getSession, so shared UI and each studio read share one lookup.
export const getSignedInUser = cache(async () => {
	const session = await getSession();
	return session?.user ?? null;
});
