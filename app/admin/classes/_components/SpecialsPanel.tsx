import Link from "next/link";
import { CalendarIcon } from "@/components/ui/icons";
import { DataCell, DataRow, DataTable } from "@/components/ui/DataTable";
import { EmptyState } from "@/components/ui/EmptyState";
import { SpecialEditor } from "@/app/admin/classes/_components/SpecialEditor";
import { adminSessionPath } from "@/lib/admin/paths";
import { MAX_UPCOMING_SPECIALS, SPECIAL_CAP_MESSAGE } from "@/lib/admin/studio-rules";
import { shortWhenLabel } from "@/lib/bookings/booking-copy";
import type { AdminClassType, AdminSpecial } from "@/lib/dal/admin";

type SpecialsPanelProps = {
	specials: AdminSpecial[];
	classTypes: AdminClassType[];
	instructors: { id: string; name: string }[];
	dateRange: { min: string; max: string };
};

/**
 * The Special sessions tab: the running, upcoming specials as a table (cards on a phone), soonest first, with Add and Edit.
 * Each title links to its session page.
 */
export function SpecialsPanel({ specials, classTypes, instructors, dateRange }: SpecialsPanelProps) {
	// Only what the form needs of each class type reaches the client.
	const classChoices = classTypes.map((classType) => ({
		id: classType.id,
		name: classType.name,
		durationMinutes: classType.durationMinutes,
		capacity: classType.capacity,
	}));
	return (
		<>
			<div className="mb-4 flex flex-wrap items-center justify-between gap-4">
				<h2 className="font-sans text-lg font-bold">Special sessions</h2>
				<SpecialEditor classTypes={classChoices} instructors={instructors} dateRange={dateRange} />
			</div>
			{/* Shown before the admin fills in the form; the action still does the real check. */}
			{specials.length >= MAX_UPCOMING_SPECIALS ? <p className="mb-4 text-sm text-ink-muted">{SPECIAL_CAP_MESSAGE}</p> : null}
			{specials.length > 0 ? (
				<DataTable
					caption="Special sessions"
					captionHidden
					columns={[
						{ label: "When" },
						{ label: "Title" },
						{ label: "Class" },
						{ label: "Instructor" },
						{ label: "Booked" },
						{ label: "Actions", srOnly: true },
					]}
				>
					{specials.map((special) => (
						<DataRow key={special.id}>
							<DataCell label="When">
								<span className="tabular-nums">{shortWhenLabel(special.startsAt, special.endsAt)}</span>
							</DataCell>
							<DataCell label="Title">
								<Link href={adminSessionPath(special.id)} className="font-semibold wrap-anywhere">
									{special.title}
								</Link>
							</DataCell>
							<DataCell label="Class">{special.classType.name}</DataCell>
							<DataCell label="Instructor">{special.instructor.name}</DataCell>
							<DataCell label="Booked">
								<span className="tabular-nums">{`${special.bookedDogs}/${special.capacity}`}</span>
							</DataCell>
							<DataCell label="Actions" actions>
								<div className="flex flex-wrap justify-end gap-2 max-md:justify-start">
									<SpecialEditor
										special={special}
										classTypes={classChoices}
										instructors={instructors}
										dateRange={dateRange}
									/>
								</div>
							</DataCell>
						</DataRow>
					))}
				</DataTable>
			) : (
				<EmptyState icon={<CalendarIcon className="size-14 text-brand" />} title="No special sessions">
					Add one for a one-off class or event.
				</EmptyState>
			)}
		</>
	);
}
