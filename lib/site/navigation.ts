// Only pages that exist are linked (description: "Only link what exists"). Each later feature adds its own links here.
import type { Role } from "@/lib/prisma";

export type NavLink = { label: string; href: string };

const CLASSES: NavLink = { label: "Classes", href: "/classes" };
const TIMETABLE: NavLink = { label: "Timetable", href: "/timetable" };
const INSTRUCTORS: NavLink = { label: "Instructors", href: "/instructors" };
const FAQ: NavLink = { label: "FAQ", href: "/faq" };
const CONTACT: NavLink = { label: "Contact", href: "/contact" };
const DEMO_NOTICE: NavLink = { label: "Demo notice and privacy", href: "/demo-notice" };
const ACCESSIBILITY: NavLink = { label: "Accessibility", href: "/accessibility" };
const INBOX: NavLink = { label: "Inbox", href: "/inbox" };

export const GUEST_NAV: readonly NavLink[] = [CLASSES, TIMETABLE, INSTRUCTORS, FAQ, CONTACT];
export const OWNER_NAV: readonly NavLink[] = [
	CLASSES,
	TIMETABLE,
	{ label: "My dogs", href: "/dogs" },
	INSTRUCTORS,
	FAQ,
	CONTACT,
	INBOX,
	{ label: "My account", href: "/account" },
];
export const ADMIN_NAV: readonly NavLink[] = [{ label: "Studio admin", href: "/admin" }, INBOX, { label: "Public site", href: "/" }];
export const FOOTER_STUDIO_LINKS: readonly NavLink[] = [CLASSES, TIMETABLE, INSTRUCTORS, FAQ, CONTACT];

/** The header and drawer links for a role; null is a signed-out visitor. */
export function navFor(role: Role | null): readonly NavLink[] {
	if (role === "ADMIN") return ADMIN_NAV;
	if (role === "OWNER") return OWNER_NAV;
	return GUEST_NAV;
}

/** The footer's Account column: where this visitor signs in or goes back to, then the demo notice and accessibility. */
export function footerAccountLinks(role: Role | null): readonly NavLink[] {
	const first: NavLink =
		role === "ADMIN"
			? { label: "Studio admin", href: "/admin" }
			: role === "OWNER"
				? { label: "My account", href: "/account" }
				: { label: "Sign in", href: "/sign-in" };
	return [first, DEMO_NOTICE, ACCESSIBILITY];
}

/** True when `href` is the page at `pathname` or a parent of it. "/" matches only itself. */
export function isCurrentPath(pathname: string | null, href: string): boolean {
	if (!pathname) return false;
	if (href === "/") return pathname === "/";
	return pathname === href || pathname.startsWith(`${href}/`);
}
