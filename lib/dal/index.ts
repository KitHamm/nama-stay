import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { err, type ResponseError } from "@kithamm/action-response";
import { auth } from "@/auth";
import type { Role } from "@/lib/prisma";

// One auth() lookup per request, however many helpers call it.
const getSession = cache(() => auth());

export function isDalError(value: unknown): value is ResponseError {
	return typeof value === "object" && value !== null && "ok" in value && value.ok === false;
}

async function requireRole(role: Role | null) {
	const session = await getSession();
	if (!session?.user) return err("You must be signed in.", "NOT_AUTHORIZED");
	if (role && session.user.role !== role) return err("You don't have access to that.", "FORBIDDEN");
	return session;
}

/** For Server Actions: returns the session, or an ActionResponse error to return directly. */
export const requireUser = () => requireRole(null);
export const requireAdmin = () => requireRole("ADMIN");
export const requireOwner = () => requireRole("OWNER");

/** For pages and layouts: redirects to sign-in instead of returning an error. */
export async function requireUserPage() {
	const session = await requireUser();
	if (isDalError(session)) redirect("/sign-in");
	return session;
}
