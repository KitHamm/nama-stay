import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { bookSession } from "@/app/actions/bookings";
import { claimSpots, declineSpots, joinWaitlist } from "@/app/actions/waitlist";
import { BookingPanel } from "@/app/book/_components/BookingPanel";
import { BookingSummary } from "@/app/book/_components/BookingSummary";
import { BookPageFrame } from "@/app/book/_components/BookPageFrame";
import { HeldSpotPanel, type HeldSpot } from "@/app/book/_components/HeldSpotPanel";
import { dayTimeLabel, deadlineLabel, sessionContext } from "@/lib/bookings/booking-copy";
import { bookingStatus } from "@/lib/bookings/booking-rules";
import { bookSessionPath } from "@/lib/bookings/links";
import { requireOwnerPage } from "@/lib/dal";
import { shownSessionName } from "@/lib/studio/session-name";
import { findBookingSession, listAlternativeSessions, listBookingDogOptions, type BookingDogOption } from "@/lib/dal/bookings";

export const metadata: Metadata = { title: "Book a session" };

export default async function BookSessionPage({ params }: PageProps<"/book/[id]">) {
	const { id } = await params;
	await requireOwnerPage(bookSessionPath(id));
	// Another demo's session, a made-up id and a removed one all look the same: a 404.
	const session = await findBookingSession(id);
	if (!session) notFound();
	const now = new Date();
	const dogs = await listBookingDogOptions(session.id, now);
	const status = bookingStatus({
		startsAt: session.startsAt,
		spotsLeft: session.spotsLeft,
		dogCount: dogs.length,
		now,
		cancelled: session.cancelled,
	});
	// A cancelled session never shows a hold or "Your other dogs": the notice and the other sessions are the whole answer.
	const over = status === "started" || status === "cancelled";
	const alternatives = status === "full" || status === "cancelled" ? await listAlternativeSessions(session, now) : [];
	const alternativeSessions = alternatives.map((s) => ({
		id: s.id,
		label: dayTimeLabel(s.startsAt),
		context: sessionContext(session.classType.name, s.startsAt),
	}));
	// A dog with a held spot is claimed above the booking form; the rest get the usual form.
	const holds: HeldSpot[] = [];
	const others: BookingDogOption[] = [];
	for (const dog of dogs) {
		if (dog.place?.kind === "held") {
			holds.push({ dog, until: dog.place.until.toISOString(), untilLabel: deadlineLabel(dog.place.until, now) });
		} else {
			others.push(dog);
		}
	}
	return (
		<BookPageFrame>
			<BookingSummary session={session} />
			<HeldSpotPanel
				holds={over ? [] : holds}
				context={sessionContext(shownSessionName(session), session.startsAt)}
				claimAction={claimSpots.bind(null, session.id)}
				declineAction={declineSpots.bind(null, session.id)}
				className={session.classType.name}
				alternatives={alternativeSessions}
			>
				{/* One wrapper with or without a hold, so the panel isn't remounted when a hold comes or goes. */}
				<div className="grid gap-5 empty:hidden">
					{holds.length > 0 && others.length > 0 && !over ? <h2 className="text-2xl">Your other dogs</h2> : null}
					{holds.length > 0 && others.length === 0 && !over ? null : (
						<BookingPanel
							hasHold={holds.length > 0}
							status={status}
							classSlug={session.classType.slug}
							className={session.classType.name}
							ownerAttends={session.classType.ownerAttends}
							spotsLeft={session.spotsLeft}
							dogs={others}
							alternatives={alternativeSessions}
							bookAction={bookSession.bind(null, session.id)}
							joinAction={joinWaitlist.bind(null, session.id)}
							shownDetails={session.special?.detailsKey}
						/>
					)}
				</div>
			</HeldSpotPanel>
		</BookPageFrame>
	);
}
