import { Badge, type BadgeTone } from "@/components/ui/Badge";
import type { UpcomingSession } from "@/lib/dal/studio";
import { formatLondonTime } from "@/lib/dates/london-time";
import { spotsStatus, type SpotsStatus } from "@/lib/studio/timetable";

export const SPOTS_TONE: Record<SpotsStatus, BadgeTone> = { open: "brand", almost: "warning", full: "muted" };

type SessionCardProps = { session: UpcomingSession; dayLabel: string; spotsLeft: number };

/** One session on the timetable: its time, class, instructor and how many spots are left. Read-only, no booking yet. */
export function SessionCard({ session, dayLabel, spotsLeft }: SessionCardProps) {
	const start = formatLondonTime(session.startsAt);
	const end = formatLondonTime(session.endsAt);
	const spots = spotsStatus(spotsLeft);
	const full = spots.status === "full";
	return (
		<article
			aria-label={`${session.classType.name}, ${dayLabel} at ${start}`}
			className={`grid min-w-0 gap-2 rounded-md border border-border p-4 lg:p-3 ${full ? "bg-surface-sunken" : "bg-surface-raised shadow-soft"}`}
		>
			<p className="font-bold tabular-nums">
				{start}
				<span className="text-ink-muted"> – {end}</span>
			</p>
			<h3 className="text-xl leading-tight lg:text-lg">{session.classType.name}</h3>
			<p className="text-sm text-ink-muted">with {session.instructor.name}</p>
			<div className="flex flex-wrap items-center gap-1.5">
				<Badge tone={SPOTS_TONE[spots.status]}>{spots.label}</Badge>
				{session.classType.ownerAttends ? <Badge tone="accent">Owner joins</Badge> : null}
			</div>
		</article>
	);
}
