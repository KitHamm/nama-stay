// Pure: imported by auth.config.ts, so it must not import Prisma, bcrypt or node:crypto at runtime.
import type { Role } from "@/lib/prisma";

const MAX_NEXT_LENGTH = 2048;
const SAME_SITE = "http://same-site.invalid";

export function roleHome(role: Role): "/admin" | "/account" {
	return role === "ADMIN" ? "/admin" : "/account";
}

/** The role a protected path needs, or null for a public path. */
// /book is left out on purpose: it would make safeNextPath drop an admin's return path, and the description wants the
// admin to land on the owner-page notice. Its pages gate with requireOwnerPage.
export function requiredRole(pathname: string): Role | null {
	if (/^\/admin(\/|$)/.test(pathname)) return "ADMIN";
	if (/^\/(account|dogs)(\/|$)/.test(pathname)) return "OWNER";
	return null;
}

/** Where a page that needs `role` sends a visitor without it: the notice, and the way back afterwards. */
export function signInPath(role: Role, next: string): string {
	return `/sign-in?${new URLSearchParams({ need: role === "ADMIN" ? "admin" : "owner", next })}`;
}

/** Pages any signed-in visitor may open, whatever the role (the demo inbox). */
export function needsAnySignIn(pathname: string): boolean {
	return /^\/inbox(\/|$)/.test(pathname);
}

/** Where a page any role may open sends a signed-out visitor: sign-in, then back to `next`. No role notice. */
export function signInReturnPath(next: string): string {
	return `/sign-in?${new URLSearchParams({ next })}`;
}

function hasControlCharacters(value: string): boolean {
	for (let i = 0; i < value.length; i++) {
		const code = value.charCodeAt(i);
		if (code < 0x20 || code === 0x7f) return true;
	}
	return false;
}

/**
 * `next` when it is a same-site path the role may open, normalised; otherwise null. Refuses absolute URLs, "//host",
 * backslashes and control characters (URL parsers drop tabs and newlines, which can turn "/\t/host" into "//host").
 */
export function safeNextPath(next: unknown, role: Role): string | null {
	if (typeof next !== "string" || next.length === 0 || next.length > MAX_NEXT_LENGTH) return null;
	if (!next.startsWith("/") || next.startsWith("//") || next.includes("\\") || hasControlCharacters(next)) return null;
	let url: URL;
	try {
		url = new URL(next, SAME_SITE);
	} catch {
		return null;
	}
	if (url.origin !== SAME_SITE) return null;
	if (url.pathname === "/sign-in" || url.pathname.startsWith("/sign-in/") || url.pathname.startsWith("/api/")) return null;
	const needed = requiredRole(url.pathname);
	if (needed && needed !== role) return null;
	return `${url.pathname}${url.search}${url.hash}`;
}
