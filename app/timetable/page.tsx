import { connection } from "next/server";
import { SessionCard } from "@/app/timetable/_components/SessionCard";
import { TimetableSummary } from "@/app/timetable/_components/TimetableStatus";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { EmptyState } from "@/components/ui/EmptyState";
import { CalendarIcon } from "@/components/ui/icons";
import { getSignedInUser } from "@/lib/dal";
import { plural } from "@/lib/bookings/booking-copy";
import { bookHref } from "@/lib/bookings/links";
import { listClassTypes, listUpcomingSessions } from "@/lib/dal/studio";
import { londonDateOf } from "@/lib/dates/london-time";
import { pageMetadata } from "@/lib/site/metadata";
import { buildWeek, resolveClassFilter, shortDateLabel, spotsLeft, TIMETABLE_PATH } from "@/lib/studio/timetable";

export const metadata = pageMetadata({
	title: "Dog yoga timetable",
	description: "The next seven days of dog yoga sessions at Nama-Stay, with the spots left in each class.",
	path: "/timetable",
});

export default async function TimetablePage({ searchParams }: PageProps<"/timetable">) {
	// The week depends on the current time, so the page renders per request and is never prerendered with a stale clock.
	await connection();
	const now = new Date();
	const [params, classTypes, sessions, user] = await Promise.all([
		searchParams,
		listClassTypes(),
		listUpcomingSessions(now),
		// The DAL and this page share the cached getSignedInUser, so the link and the data always agree.
		getSignedInUser(),
	]);
	const classSlug = resolveClassFilter(
		params.class,
		classTypes.map((c) => c.slug),
	);
	const shown = classSlug ? sessions.filter((s) => s.classType.slug === classSlug) : sessions;
	const week = buildWeek(shown, now);
	// Every running, upcoming special, soonest first. One in the next seven days is on its day in the week as well.
	const specials = shown.filter((s) => s.special && !s.cancelled && s.startsAt.getTime() > now.getTime());
	const total = week.reduce((count, day) => count + day.sessions.length, 0);
	// Screen reader users hear the result when the filter changes. The summary goes to the layout's live region, which
	// stays mounted while this page's loading boundary swaps the week.
	const className = classTypes.find((c) => c.slug === classSlug)?.name;
	const summary = `Showing ${plural(total, "session", "sessions")}${specials.length > 0 ? ` and ${plural(specials.length, "special session", "special sessions")}` : ""}${className ? ` for ${className}` : ""}`;

	return (
		<div className="mx-auto w-full max-w-6xl px-5 pb-16">
			<TimetableSummary text={summary} />
			{specials.length > 0 ? (
				<section aria-labelledby="special-sessions" className="mb-10">
					<h2 id="special-sessions" className="mb-3.5 border-b border-border pb-2 text-xl">
						Special sessions
					</h2>
					<div className="grid gap-3 md:grid-cols-2">
						{specials.map((session) => (
							<SessionCard
								key={session.id}
								session={session}
								dayLabel={shortDateLabel(londonDateOf(session.startsAt))}
								spotsLeft={spotsLeft(session.capacity, session.bookedDogs)}
								bookHref={bookHref(session, user !== null)}
								ownerPlace={session.ownerPlace}
								cancelled={session.cancelled}
								detailed
							/>
						))}
					</div>
				</section>
			) : null}
			{total === 0 && classSlug ? (
				<EmptyState
					icon={<CalendarIcon className="size-14 text-brand" />}
					title="No sessions to show"
					action={
						<ButtonLink href={TIMETABLE_PATH} variant="secondary">
							Show all classes
						</ButtonLink>
					}
				>
					Nothing matches this filter in the next seven days. Try another class.
				</EmptyState>
			) : total === 0 ? (
				<EmptyState icon={<CalendarIcon className="size-14 text-brand" />} title="Nothing on in the next seven days" />
			) : (
				<div className="grid gap-6 xl:grid-cols-7 xl:items-start xl:gap-3.5">
					{week.map((day) => (
						<section key={day.key} aria-labelledby={`day-${day.key}`} className="min-w-0">
							<h2
								id={`day-${day.key}`}
								className="mb-3.5 flex items-baseline justify-between gap-2 border-b border-border pb-2 text-xl xl:flex-col xl:items-start xl:gap-0 xl:text-lg"
							>
								<span>{day.heading}</span>{" "}
								<small className="font-sans text-sm font-medium text-ink-muted">{day.dateLabel}</small>
							</h2>
							{day.sessions.length > 0 ? (
								<div className="grid gap-3 md:max-xl:grid-cols-2">
									{day.sessions.map((session) => (
										<SessionCard
											key={session.id}
											session={session}
											dayLabel={day.shortLabel}
											spotsLeft={spotsLeft(session.capacity, session.bookedDogs)}
											bookHref={bookHref(session, user !== null)}
											ownerPlace={session.ownerPlace}
											cancelled={session.cancelled}
										/>
									))}
								</div>
							) : (
								<p className="text-sm text-ink-muted">No sessions.</p>
							)}
						</section>
					))}
				</div>
			)}
		</div>
	);
}
