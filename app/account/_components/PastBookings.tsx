import { BookingDogs } from "@/app/account/_components/BookingDogs";
import { CancelledBadge } from "@/components/CancelledBadge";
import { Badge } from "@/components/ui/Badge";
import { DataCell, DataRow, DataTable } from "@/components/ui/DataTable";

export type PastRow = {
	id: string;
	className: string;
	ownerAttends: boolean;
	when: string;
	dogs: { id: string; name: string; avatar: number }[];
	instructorName: string;
	status: "In progress" | "Finished" | "Cancelled";
};

/** The started bookings, most recent first. They can't be cancelled. */
export function PastBookings({ bookings }: { bookings: PastRow[] }) {
	return (
		<DataTable
			caption="Past"
			columns={[{ label: "Class" }, { label: "When" }, { label: "Dogs" }, { label: "With" }, { label: "Status" }]}
		>
			{bookings.map((row) => (
				<DataRow key={row.id}>
					<DataCell label="Class">
						<strong>{row.className}</strong>
						{row.ownerAttends ? <Badge tone="accent">Owner joins</Badge> : null}
					</DataCell>
					<DataCell label="When">
						<span className="tabular-nums">{row.when}</span>
					</DataCell>
					<DataCell label="Dogs">
						<BookingDogs dogs={row.dogs} />
					</DataCell>
					<DataCell label="With">{row.instructorName}</DataCell>
					<DataCell label="Status">
						{row.status === "Cancelled" ? (
							<CancelledBadge />
						) : (
							<Badge tone={row.status === "In progress" ? "info" : "muted"}>{row.status}</Badge>
						)}
					</DataCell>
				</DataRow>
			))}
		</DataTable>
	);
}
