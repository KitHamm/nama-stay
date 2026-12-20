import { CalendarIcon } from "@/components/ui/icons";
import { DataCell, DataRow, DataTable } from "@/components/ui/DataTable";
import { EmptyState } from "@/components/ui/EmptyState";
import { RemoveSlotButton } from "@/app/admin/classes/_components/RemoveSlotButton";
import { SlotEditor } from "@/app/admin/classes/_components/SlotEditor";
import type { AdminClassType, AdminSlot } from "@/lib/dal/admin";
import { WEEKDAY_LABELS } from "@/lib/studio/weekdays";

type SchedulePanelProps = { slots: AdminSlot[]; classTypes: AdminClassType[]; instructors: { id: string; name: string }[] };

/** The Weekly schedule tab: the live slots as a table (cards on a phone), with Add, Edit and Remove. */
export function SchedulePanel({ slots, classTypes, instructors }: SchedulePanelProps) {
	// Only the id and name of each class type reach the client.
	const classChoices = classTypes.map((classType) => ({ id: classType.id, name: classType.name }));
	return (
		<>
			<div className="mb-4 flex flex-wrap items-center justify-between gap-4">
				<h2 className="font-sans text-lg font-bold">Weekly schedule</h2>
				<SlotEditor classTypes={classChoices} instructors={instructors} />
			</div>
			{slots.length > 0 ? (
				<DataTable
					caption="Weekly schedule"
					captionHidden
					columns={[
						{ label: "Day" },
						{ label: "Time" },
						{ label: "Class" },
						{ label: "Instructor" },
						{ label: "Actions", srOnly: true },
					]}
				>
					{slots.map((slot) => (
						<DataRow key={slot.id}>
							<DataCell label="Day">{WEEKDAY_LABELS[slot.weekday]}</DataCell>
							<DataCell label="Time">
								<span className="tabular-nums">{slot.startTime}</span>
							</DataCell>
							<DataCell label="Class">{slot.classType.name}</DataCell>
							<DataCell label="Instructor">{slot.instructor.name}</DataCell>
							<DataCell label="Actions" actions>
								<div className="flex flex-wrap justify-end gap-2 max-md:justify-start">
									<SlotEditor slot={slot} classTypes={classChoices} instructors={instructors} />
									<RemoveSlotButton
										id={slot.id}
										label={`${WEEKDAY_LABELS[slot.weekday]} ${slot.startTime} ${slot.classType.name}`}
									/>
								</div>
							</DataCell>
						</DataRow>
					))}
				</DataTable>
			) : (
				<EmptyState icon={<CalendarIcon className="size-14 text-brand" />} title="No sessions scheduled">
					Add a session to start the week.
				</EmptyState>
			)}
		</>
	);
}
