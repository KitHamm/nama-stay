import { CancelledBadge } from "@/components/CancelledBadge";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Eyebrow } from "@/components/ui/Eyebrow";
import { capacityLabel, capacitySummary, longWhenLabel } from "@/lib/bookings/booking-copy";
import type { BookingSession } from "@/lib/dal/bookings";
import { shownSessionName } from "@/lib/studio/session-name";
import { SPOTS_TONE, spotsStatus } from "@/lib/studio/timetable";

/** The session the visitor is booking: class, spots, when, the instructor and the capacity. */
export function BookingSummary({ session }: { session: BookingSession }) {
	const spots = spotsStatus(session.spotsLeft);
	return (
		<Card as="section" aria-labelledby="booking-summary">
			<div className="flex flex-wrap items-start justify-between gap-3">
				<div className="min-w-0">
					<Eyebrow>{session.special ? "Special session" : "Class"}</Eyebrow>
					<h2 id="booking-summary" className="mt-1 text-2xl wrap-anywhere">
						{shownSessionName(session)}
					</h2>
					{session.special ? <p className="text-sm text-ink-muted">{session.classType.name}</p> : null}
				</div>
				<div className="flex flex-wrap items-center gap-1.5">
					{session.cancelled ? <CancelledBadge /> : <Badge tone={SPOTS_TONE[spots.status]}>{spots.label}</Badge>}
					{session.classType.ownerAttends ? <Badge tone="accent">Owner joins</Badge> : null}
				</div>
			</div>
			{session.special?.note ? <p className="mt-3 wrap-anywhere whitespace-pre-line">{session.special.note}</p> : null}
			<dl className="mt-4 grid gap-1.5 text-sm">
				<div className="flex gap-4">
					<dt className="w-20 shrink-0 text-ink-muted">When</dt>
					<dd className="font-medium">{longWhenLabel(session.startsAt, session.endsAt)}</dd>
				</div>
				<div className="flex gap-4">
					<dt className="w-20 shrink-0 text-ink-muted">With</dt>
					<dd className="font-medium">{session.instructor.name}</dd>
				</div>
				<div className="flex gap-4">
					<dt className="w-20 shrink-0 text-ink-muted">Capacity</dt>
					<dd className="font-medium">
						{session.cancelled
							? capacityLabel(session.capacity, session.classType.ownerAttends)
							: capacitySummary(session.capacity, session.spotsLeft, session.classType.ownerAttends)}
					</dd>
				</div>
			</dl>
		</Card>
	);
}
