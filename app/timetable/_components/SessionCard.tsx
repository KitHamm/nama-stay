import { CancelledBadge } from "@/components/CancelledBadge";
import { SpecialBadge } from "@/components/SpecialBadge";
import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/ButtonLink";
import type { UpcomingSession } from "@/lib/dal/studio";
import { formatLondonTime } from "@/lib/dates/london-time";
import type { OwnerPlace } from "@/lib/waitlist/waitlist-rules";
import { SPOTS_TONE, spotsStatus } from "@/lib/studio/timetable";
import { shownSessionName } from "@/lib/studio/session-name";

type SessionCardProps = {
	session: UpcomingSession;
	dayLabel: string;
	spotsLeft: number;
	/** Where the card's button goes. Without it the card shows no button. */
	bookHref?: string;
	/** The signed-in owner's place in this session: a held spot, or a place on the waitlist. */
	ownerPlace?: OwnerPlace["kind"];
	/** The studio cancelled it: the card says so and has no button. */
	cancelled?: boolean;
	/** In the Special sessions section: the card also shows its date and its note. */
	detailed?: boolean;
};

/**
 * One session on the timetable: its time, class, instructor, how many spots are left, and its one button. A full session
 * offers the waitlist; a spot held for the owner is claimed. A cancelled session shows no button.
 */
export function SessionCard({ session, dayLabel, spotsLeft, bookHref, ownerPlace, cancelled = false, detailed = false }: SessionCardProps) {
	const start = formatLondonTime(session.startsAt);
	const end = formatLondonTime(session.endsAt);
	const spots = spotsStatus(spotsLeft);
	const full = spots.status === "full";
	const name = shownSessionName(session);
	const context = `${name}, ${dayLabel} at ${start}`;
	const special = session.special;
	// A held spot is claimed whether or not the session is full, since a held spot counts as taken.
	const action =
		ownerPlace === "held"
			? { label: "Claim spot", secondary: false }
			: full && ownerPlace === "waiting"
				? { label: "On waitlist", secondary: true }
				: full
					? { label: "Join waitlist", secondary: true }
					: { label: "Book", secondary: false };
	return (
		<article
			aria-label={context}
			className={`grid min-w-0 gap-2 rounded-md border border-border p-4 xl:p-3 ${full || cancelled ? "bg-surface-sunken" : "bg-surface-raised shadow-soft"}`}
		>
			<p className="font-bold tabular-nums">
				{detailed ? `${dayLabel}, ` : null}
				{start}
				<span className="text-ink-muted"> – {end}</span>
			</p>
			<h3 className="text-xl leading-tight wrap-anywhere xl:text-lg">{name}</h3>
			{special ? <p className="text-sm text-ink-muted">{session.classType.name}</p> : null}
			<p className="text-sm text-ink-muted">with {session.instructor.name}</p>
			<div className="flex flex-wrap items-center gap-1.5">
				{special ? <SpecialBadge /> : null}
				{cancelled ? <CancelledBadge /> : <Badge tone={SPOTS_TONE[spots.status]}>{spots.label}</Badge>}
				{session.classType.ownerAttends ? <Badge tone="accent">Owner joins</Badge> : null}
			</div>
			{detailed && special?.note ? <p className="text-sm wrap-anywhere whitespace-pre-line">{special.note}</p> : null}
			{bookHref === undefined || cancelled ? null : (
				<ButtonLink
					href={bookHref}
					variant={action.secondary ? "secondary" : undefined}
					size="sm"
					className="mt-1 justify-self-start"
				>
					{action.label}
					<span className="sr-only"> {context}</span>
				</ButtonLink>
			)}
		</article>
	);
}
