import { signInPath } from "@/lib/auth/landing";
import { STUDIO_TEMPLATE } from "@/lib/studio/template";

export const BOOK_PATH = "/book";

export function bookSessionPath(sessionId: string): string {
	return `${BOOK_PATH}/${encodeURIComponent(sessionId)}`;
}

/** The signed-out link target: template sessions have no database id, so the slot and start identify them. */
export function bookSlotPath(slotSlug: string, startsAt: Date): string {
	return `${BOOK_PATH}?${new URLSearchParams({ slot: slotSlug, at: startsAt.toISOString() })}`;
}

/** The signed-out link to a template special. It names the special and not its date, so it still lands after the week rolls over. */
export function bookSpecialPath(templateSlug: string): string {
	return `${BOOK_PATH}?${new URLSearchParams({ special: templateSlug })}`;
}

/** The special a link names, or null when it is missing, repeated or not one of the template's. */
export function parseSpecialLink(raw: unknown): string | null {
	return typeof raw === "string" && STUDIO_TEMPLATE.specials.some((special) => special.slug === raw) ? raw : null;
}

/** Where a timetable card's Book goes: the session by id when signed in, otherwise sign-in and back to the slot link. */
export function bookHref(
	session: { id: string; slotSlug: string | null; startsAt: Date; special?: { templateSlug: string | null } },
	signedIn: boolean,
): string {
	if (signedIn) return bookSessionPath(session.id);
	if (session.special?.templateSlug) return signInPath("OWNER", bookSpecialPath(session.special.templateSlug));
	// Signed-out sessions come from the template, so one without a link is a broken template: fail loudly.
	if (session.slotSlug === null) throw new Error(`Session ${session.id} has no signed-out link`);
	return signInPath("OWNER", bookSlotPath(session.slotSlug, session.startsAt));
}

/**
 * The slot link's pair, or null when either part is missing, repeated, an unknown slot slug, or not exactly the
 * instant format bookSlotPath writes (toISOString), so only links the timetable made resolve.
 */
export function parseSlotLink(slot: unknown, at: unknown): { slotSlug: string; startsAt: Date } | null {
	if (typeof slot !== "string" || typeof at !== "string") return null;
	if (!STUDIO_TEMPLATE.weeklySlots.some((s) => s.slug === slot)) return null;
	const startsAt = new Date(at);
	if (Number.isNaN(startsAt.getTime()) || startsAt.toISOString() !== at) return null;
	return { slotSlug: slot, startsAt };
}
