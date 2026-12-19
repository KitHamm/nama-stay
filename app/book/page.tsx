import type { Metadata } from "next";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { BookPageFrame } from "@/app/book/_components/BookPageFrame";
import { BOOK_PATH, bookSessionPath, parseSlotLink } from "@/lib/bookings/links";
import { requireOwnerPage } from "@/lib/dal";
import { findSessionIdBySlot } from "@/lib/dal/bookings";

export const metadata: Metadata = { title: "Book a session" };

// Not in requiredRole (lib/auth/landing.ts) on purpose: an admin's sign-in must keep this return path so it lands on the
// owner-page notice. requireOwnerPage is the gate.
export default async function BookBySlotPage({ searchParams }: PageProps<"/book">) {
	// The started check depends on the current time, so the page renders per request.
	await connection();
	const params = await searchParams;
	const slot = typeof params.slot === "string" ? params.slot : "";
	const at = typeof params.at === "string" ? params.at : "";
	await requireOwnerPage(`${BOOK_PATH}?${new URLSearchParams({ slot, at })}`);
	const link = parseSlotLink(params.slot, params.at);
	if (!link) notFound();
	const sessionId = await findSessionIdBySlot(link.slotSlug, link.startsAt);
	if (sessionId) redirect(bookSessionPath(sessionId));
	// A start that has passed may predate this demo's sessions: show the started state rather than a 404.
	if (link.startsAt.getTime() > new Date().getTime()) notFound();
	return (
		<BookPageFrame>
			<AlertBanner tone="info" title="This session has already started." live={false}>
				<p>Choose a later session from the timetable.</p>
				<ButtonLink href="/timetable" variant="secondary" size="sm">
					View timetable
				</ButtonLink>
			</AlertBanner>
		</BookPageFrame>
	);
}
