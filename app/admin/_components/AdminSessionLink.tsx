import Link from "next/link";
import { CancelledBadge } from "@/components/CancelledBadge";
import { SpecialBadge } from "@/components/SpecialBadge";
import { Badge } from "@/components/ui/Badge";
import { adminSessionPath } from "@/lib/admin/paths";
import type { AdminWeekSession } from "@/lib/dal/admin";
import { formatLondonTime } from "@/lib/dates/london-time";

/**
 * One session on the week view: its time, class, booked count and a meter. Started sessions are sunken and marked Past. A
 * cancelled session is sunken too, and shows its badge in place of the count, meter and Full, and still links to its page.
 */
export function AdminSessionLink({ session, past }: { session: AdminWeekSession; past: boolean }) {
	const full = session.bookedDogs >= session.capacity;
	return (
		<Link
			href={adminSessionPath(session.id)}
			className={`grid wrap-anywhere min-h-11 gap-1 rounded-sm border border-border px-3 py-2.5 text-sm text-ink no-underline transition-colors hover:bg-brand-soft hover:text-ink ${past || session.cancelled ? "bg-surface-sunken" : "bg-surface-raised"}`}
		>
			<span className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
				<b className="tabular-nums">{formatLondonTime(session.startsAt)}</b> {session.className}
				{session.special ? <SpecialBadge /> : null}
				{session.cancelled ? <CancelledBadge /> : full ? <Badge tone="accent">Full</Badge> : null}
				{past ? <Badge tone="muted">Past</Badge> : null}
			</span>
			{session.special ? <span className="text-ink-muted">{session.special.classTypeName}</span> : null}
			{session.cancelled ? null : (
				<>
					<span className="text-ink-muted tabular-nums">{`${session.bookedDogs}/${session.capacity} booked`}</span>
					{/* The text above says the same, so the bar is decorative. */}
					<progress
						aria-hidden="true"
						max={session.capacity}
						value={session.bookedDogs}
						className={`booked-meter ${full ? "text-accent" : ""}`}
					/>
				</>
			)}
		</Link>
	);
}
