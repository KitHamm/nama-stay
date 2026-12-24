import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/ButtonLink";
import type { UpcomingSession } from "@/lib/dal/studio";
import { formatLondonTime } from "@/lib/dates/london-time";
import type { OwnerPlace } from "@/lib/waitlist/waitlist-rules";
import { SPOTS_TONE, spotsStatus } from "@/lib/studio/timetable";

type SessionCardProps = {
	session: UpcomingSession;
	dayLabel: string;
	spotsLeft: number;
	/** Where the card's button goes. Without it the card shows no button. */
	bookHref?: string;
	/** The signed-in owner's place in this session: a held spot, or a place on the waitlist. */
	ownerPlace?: OwnerPlace["kind"];
};

/**
 * One session on the timetable: its time, class, instructor, how many spots are left, and its one button. A full session
 * offers the waitlist; a spot held for the owner is claimed.
 */
export function SessionCard({ session, dayLabel, spotsLeft, bookHref, ownerPlace }: SessionCardProps) {
	const start = formatLondonTime(session.startsAt);
	const end = formatLondonTime(session.endsAt);
	const spots = spotsStatus(spotsLeft);
	const full = spots.status === "full";
	const context = `${session.classType.name}, ${dayLabel} at ${start}`;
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
			className={`grid min-w-0 gap-2 rounded-md border border-border p-4 xl:p-3 ${full ? "bg-surface-sunken" : "bg-surface-raised shadow-soft"}`}
		>
			<p className="font-bold tabular-nums">
				{start}
				<span className="text-ink-muted"> – {end}</span>
			</p>
			<h3 className="text-xl leading-tight xl:text-lg">{session.classType.name}</h3>
			<p className="text-sm text-ink-muted">with {session.instructor.name}</p>
			<div className="flex flex-wrap items-center gap-1.5">
				<Badge tone={SPOTS_TONE[spots.status]}>{spots.label}</Badge>
				{session.classType.ownerAttends ? <Badge tone="accent">Owner joins</Badge> : null}
			</div>
			{bookHref === undefined ? null : (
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
