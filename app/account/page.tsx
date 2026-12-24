import type { Metadata } from "next";
import { cookies } from "next/headers";
import { BookingFlash } from "@/app/account/_components/BookingFlash";
import { PastBookings, type PastRow } from "@/app/account/_components/PastBookings";
import { UpcomingBookings, type UpcomingRow } from "@/app/account/_components/UpcomingBookings";
import { WaitlistTable, type WaitlistRow } from "@/app/account/_components/WaitlistTable";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { EmptyState } from "@/components/ui/EmptyState";
import { CalendarIcon, PlusIcon } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/PageHeader";
import { cancelDialogBody, deadlineLabel, sessionContext, shortWhenLabel } from "@/lib/bookings/booking-copy";
import { pastStatus } from "@/lib/bookings/booking-rules";
import { BOOKING_FLASH_COOKIE, bookingFlashMessage } from "@/lib/bookings/flash";
import { bookSessionPath } from "@/lib/bookings/links";
import { requireOwnerPage } from "@/lib/dal";
import { listOwnerBookings, listOwnerWaitlist } from "@/lib/dal/bookings";

export const metadata: Metadata = { title: "My bookings" };

export default async function AccountPage() {
	const session = await requireOwnerPage("/account");
	const now = new Date();
	const [{ upcoming, past }, waitlist, cookieStore] = await Promise.all([listOwnerBookings(now), listOwnerWaitlist(now), cookies()]);
	const flashValue = cookieStore.get(BOOKING_FLASH_COOKIE)?.value;
	const flash = bookingFlashMessage(flashValue);
	const upcomingRows: UpcomingRow[] = upcoming.map((booking) => ({
		id: booking.id,
		className: booking.className,
		ownerAttends: booking.ownerAttends,
		when: shortWhenLabel(booking.startsAt, booking.endsAt),
		context: sessionContext(booking.className, booking.startsAt),
		dogs: booking.dogs,
		instructorName: booking.instructorName,
		dialogBody: cancelDialogBody(
			booking.className,
			booking.startsAt,
			booking.dogs.map((dog) => dog.name),
		),
		cancelled: booking.cancelled,
	}));
	const waitlistRows: WaitlistRow[] = waitlist.map((entry) => ({
		id: entry.id,
		className: entry.className,
		ownerAttends: entry.ownerAttends,
		when: shortWhenLabel(entry.startsAt, entry.endsAt),
		context: `${entry.dog.name}, ${sessionContext(entry.className, entry.startsAt)}`,
		dog: entry.dog,
		status:
			entry.place.kind === "waiting" ? `Number ${entry.place.number} in line` : `Held until ${deadlineLabel(entry.place.until, now)}`,
		claimHref: entry.place.kind === "held" ? bookSessionPath(entry.sessionId) : null,
	}));
	const pastRows: PastRow[] = past.map((booking) => ({
		id: booking.id,
		className: booking.className,
		ownerAttends: booking.ownerAttends,
		when: shortWhenLabel(booking.startsAt, booking.endsAt),
		dogs: booking.dogs,
		instructorName: booking.instructorName,
		status: booking.cancelled ? "Cancelled" : pastStatus(booking.endsAt, now),
	}));
	return (
		<>
			<PageHeader
				eyebrow={`Signed in as ${session.user.name}`}
				title="My bookings"
				action={
					<div className="flex flex-wrap gap-3">
						<ButtonLink href="/timetable">
							Book a session
							<PlusIcon className="size-5" />
						</ButtonLink>
						<ButtonLink href="/dogs" variant="secondary">
							My dogs
						</ButtonLink>
					</div>
				}
			/>
			<div className="mx-auto w-full max-w-6xl px-5 pb-16">
				{flash ? <BookingFlash key={flashValue} message={flash} /> : null}
				<div className="grid gap-12">
					{upcomingRows.length > 0 ? (
						<UpcomingBookings bookings={upcomingRows} />
					) : (
						<EmptyState
							icon={<CalendarIcon className="size-14 text-brand" />}
							title="No upcoming bookings"
							action={<ButtonLink href="/timetable">View timetable</ButtonLink>}
						>
							When you book a session it will appear here. The timetable shows the next seven days.
						</EmptyState>
					)}
					{waitlistRows.length > 0 ? <WaitlistTable rows={waitlistRows} /> : null}
					{pastRows.length > 0 ? <PastBookings bookings={pastRows} /> : null}
					<p className="max-w-2xl text-ink-muted">
						This demo account and everything in it is deleted 24 hours after it was created.
					</p>
				</div>
			</div>
		</>
	);
}
