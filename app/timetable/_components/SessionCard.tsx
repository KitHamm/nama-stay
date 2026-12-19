import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ButtonLink } from "@/components/ui/ButtonLink";
import type { UpcomingSession } from "@/lib/dal/studio";
import { formatLondonTime } from "@/lib/dates/london-time";
import { SPOTS_TONE, spotsStatus } from "@/lib/studio/timetable";

type SessionCardProps = {
	session: UpcomingSession;
	dayLabel: string;
	spotsLeft: number;
	/** Where Book goes. Without it the card shows no Book or Full button. */
	bookHref?: string;
};

/** One session on the timetable: its time, class, instructor, how many spots are left, and Book (or a disabled Full). */
export function SessionCard({ session, dayLabel, spotsLeft, bookHref }: SessionCardProps) {
	const start = formatLondonTime(session.startsAt);
	const end = formatLondonTime(session.endsAt);
	const spots = spotsStatus(spotsLeft);
	const full = spots.status === "full";
	const context = `${session.classType.name}, ${dayLabel} at ${start}`;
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
			{bookHref === undefined ? null : full ? (
				<Button variant="secondary" size="sm" aria-disabled="true" className="mt-1 justify-self-start xl:px-2 xl:text-xs">
					Full<span className="sr-only">: {context}</span>
				</Button>
			) : (
				<ButtonLink href={bookHref} size="sm" className="mt-1 justify-self-start xl:px-2 xl:text-xs">
					Book<span className="sr-only"> {context}</span>
				</ButtonLink>
			)}
		</article>
	);
}
