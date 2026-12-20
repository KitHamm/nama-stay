import { DataCell, DataRow, DataTable } from "@/components/ui/DataTable";
import { EmptyState } from "@/components/ui/EmptyState";
import { PawIcon } from "@/components/ui/icons";
import { ClassTypeEditor } from "@/app/admin/classes/_components/ClassTypeEditor";
import { RemoveClassTypeButton } from "@/app/admin/classes/_components/RemoveClassTypeButton";
import type { AdminClassType } from "@/lib/dal/admin";

/** The Class types tab: the live class types as a table (cards on a phone), with Add, Edit and Remove. */
export function ClassTypesPanel({ classTypes }: { classTypes: AdminClassType[] }) {
	return (
		<>
			<div className="mb-4 flex flex-wrap items-center justify-between gap-4">
				<h2 className="font-sans text-lg font-bold">Class types</h2>
				<ClassTypeEditor />
			</div>
			{classTypes.length > 0 ? (
				<DataTable
					caption="Class types"
					captionHidden
					columns={[
						{ label: "Name" },
						{ label: "Duration" },
						{ label: "Capacity" },
						{ label: "Owner attends" },
						{ label: "Actions", srOnly: true },
					]}
				>
					{classTypes.map((classType) => (
						<DataRow key={classType.id}>
							<DataCell label="Name">
								<strong>{classType.name}</strong>
							</DataCell>
							<DataCell label="Duration">
								<span className="tabular-nums">{`${classType.durationMinutes} min`}</span>
							</DataCell>
							<DataCell label="Capacity">
								<span className="tabular-nums">{classType.capacity}</span>
							</DataCell>
							<DataCell label="Owner attends">{classType.ownerAttends ? "Yes" : "No"}</DataCell>
							<DataCell label="Actions" actions>
								<div className="flex flex-wrap justify-end gap-2 max-md:justify-start">
									<ClassTypeEditor classType={classType} />
									<RemoveClassTypeButton id={classType.id} name={classType.name} />
								</div>
							</DataCell>
						</DataRow>
					))}
				</DataTable>
			) : (
				<EmptyState icon={<PawIcon className="size-14 text-brand" />} title="No class types" />
			)}
		</>
	);
}
