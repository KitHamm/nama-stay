import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { AdminHeader } from "@/app/admin/_components/AdminHeader";
import { AttendanceToggle } from "@/app/admin/sessions/[id]/_components/AttendanceToggle";
import { DataCell, DataRow, DataTable } from "@/components/ui/DataTable";
import { EmptyState } from "@/components/ui/EmptyState";
import { BackIcon, PawIcon } from "@/components/ui/icons";
import { ATTENDANCE_NOT_OPEN_MESSAGE } from "@/lib/admin/studio-rules";
import { adminSessionPath } from "@/lib/admin/paths";
import { adminWeekHref, mondayOf } from "@/lib/admin/week";
import { findAdminSession } from "@/lib/dal/admin";
import { requireAdminPage } from "@/lib/dal";
import { formatLondonTime, londonDateOf } from "@/lib/dates/london-time";
import { longDateLabel } from "@/lib/studio/timetable";

export async function generateMetadata({ params }: PageProps<"/admin/sessions/[id]">): Promise<Metadata> {
	const { id } = await params;
	await requireAdminPage(adminSessionPath(id));
	const session = await findAdminSession(id);
	return { title: session ? session.className : "Session" };
}

export default async function AdminSessionPage({ params }: PageProps<"/admin/sessions/[id]">) {
	const { id } = await params;
	await requireAdminPage(adminSessionPath(id));
	// Whether attendance is open depends on the clock, so the page renders per request.
	await connection();
	const now = new Date();
	// A made-up id and another demo's session look the same: a 404.
	const session = await findAdminSession(id);
	if (!session) notFound();
	const started = session.startsAt.getTime() <= now.getTime();
	const present = session.attendees.filter((attendee) => attendee.attendance === "PRESENT").length;
	const day = londonDateOf(session.startsAt);
	return (
		<>
			<nav aria-label="Breadcrumb" className="mx-auto w-full max-w-6xl px-5 pt-8 text-sm">
				<Link href={adminWeekHref(mondayOf(day))} className="inline-flex min-h-11 items-center gap-1.5">
					<BackIcon className="size-4" />
					Timetable
				</Link>
			</nav>
			<AdminHeader
				title={session.className}
				lead={`${longDateLabel(day)}, ${formatLondonTime(session.startsAt)} to ${formatLondonTime(session.endsAt)}. ${session.instructorName}`}
				topClassName="pt-2"
			>
				<dl className="flex flex-wrap gap-x-8 gap-y-2">
					<div className="flex flex-col-reverse">
						<dt className="text-sm text-ink-muted">Capacity</dt>
						<dd className="text-xl font-bold tabular-nums">{session.capacity}</dd>
					</div>
					<div className="flex flex-col-reverse">
						<dt className="text-sm text-ink-muted">Booked</dt>
						<dd className="text-xl font-bold tabular-nums">{session.attendees.length}</dd>
					</div>
					<div className="flex flex-col-reverse">
						<dt className="text-sm text-ink-muted">Present</dt>
						<dd className="text-xl font-bold tabular-nums">{present}</dd>
					</div>
				</dl>
			</AdminHeader>
			<div className="mx-auto w-full max-w-6xl px-5 pb-16">
				{session.attendees.length === 0 ? (
					<EmptyState icon={<PawIcon className="size-14 text-brand" />} title="No attendees">
						Nobody has booked this session.
					</EmptyState>
				) : (
					<>
						{started ? null : (
							<p id="attendance-hint" className="mb-4 text-sm text-ink-muted">
								{ATTENDANCE_NOT_OPEN_MESSAGE}
							</p>
						)}
						<DataTable
							caption="Attendees"
							captionHidden
							columns={[
								{ label: "Owner" },
								{ label: "Dog" },
								{ label: "Breed" },
								{ label: "Notes" },
								{ label: "Attendance" },
							]}
						>
							{session.attendees.map((attendee) => (
								<DataRow key={attendee.id}>
									<DataCell label="Owner">{attendee.ownerName}</DataCell>
									<DataCell label="Dog">
										<strong>{attendee.dogName}</strong>
									</DataCell>
									<DataCell label="Breed">{attendee.breed}</DataCell>
									<DataCell label="Notes">
										{attendee.notes ? (
											<span className="break-words whitespace-pre-line">{attendee.notes}</span>
										) : (
											<span className="text-ink-muted">None</span>
										)}
									</DataCell>
									<DataCell label="Attendance">
										<AttendanceToggle
											bookingDogId={attendee.id}
											dogName={attendee.dogName}
											mark={attendee.attendance}
											disabled={!started}
										/>
									</DataCell>
								</DataRow>
							))}
						</DataTable>
					</>
				)}
			</div>
		</>
	);
}
