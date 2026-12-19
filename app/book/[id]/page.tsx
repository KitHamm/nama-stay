import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { bookSession } from "@/app/actions/bookings";
import { BookingPanel } from "@/app/book/_components/BookingPanel";
import { BookingSummary } from "@/app/book/_components/BookingSummary";
import { BookPageFrame } from "@/app/book/_components/BookPageFrame";
import { dayTimeLabel, sessionContext } from "@/lib/bookings/booking-copy";
import { bookingStatus } from "@/lib/bookings/booking-rules";
import { bookSessionPath } from "@/lib/bookings/links";
import { requireOwnerPage } from "@/lib/dal";
import { findBookingSession, listAlternativeSessions, listBookingDogOptions } from "@/lib/dal/bookings";

export const metadata: Metadata = { title: "Book a session" };

export default async function BookSessionPage({ params }: PageProps<"/book/[id]">) {
	const { id } = await params;
	await requireOwnerPage(bookSessionPath(id));
	// Another demo's session, a made-up id and a removed one all look the same: a 404.
	const session = await findBookingSession(id);
	if (!session) notFound();
	const now = new Date();
	const dogs = await listBookingDogOptions(session.id);
	const status = bookingStatus({ startsAt: session.startsAt, spotsLeft: session.spotsLeft, dogCount: dogs.length, now });
	const alternatives = status === "full" ? await listAlternativeSessions(session, now) : [];
	return (
		<BookPageFrame>
			<BookingSummary session={session} />
			<BookingPanel
				status={status}
				classSlug={session.classType.slug}
				className={session.classType.name}
				ownerAttends={session.classType.ownerAttends}
				spotsLeft={session.spotsLeft}
				dogs={dogs}
				alternatives={alternatives.map((s) => ({
					id: s.id,
					label: dayTimeLabel(s.startsAt),
					context: sessionContext(session.classType.name, s.startsAt),
				}))}
				bookAction={bookSession.bind(null, session.id)}
			/>
		</BookPageFrame>
	);
}
