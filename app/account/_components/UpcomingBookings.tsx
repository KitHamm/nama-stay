"use client";

import Link from "next/link";
import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import type { ActionResponse } from "@kithamm/action-response";
import { cancelBooking } from "@/app/actions/bookings";
import { BookingDogs } from "@/app/account/_components/BookingDogs";
import { CancelledBadge } from "@/components/CancelledBadge";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Badge } from "@/components/ui/Badge";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { DataCell, DataRow, DataTable } from "@/components/ui/DataTable";

export type UpcomingRow = {
	id: string;
	className: string;
	ownerAttends: boolean;
	when: string;
	/** Screen-reader context for the Cancel button, so each row's button names its booking. */
	context: string;
	dogs: { id: string; name: string; avatar: number }[];
	instructorName: string;
	dialogBody: string;
	/** The studio cancelled the session: the row shows a Cancelled badge and no Cancel button. */
	cancelled?: boolean;
};

/** The upcoming bookings table, each row with a Cancel that asks first. */
export function UpcomingBookings({ bookings }: { bookings: UpcomingRow[] }) {
	const [state, dispatch, pending] = useActionState<ActionResponse | undefined, string>(
		async (_previous, id) => cancelBooking(id),
		undefined,
	);
	// Which row's Cancel started the action in flight, so only that button shows busy. Set in the confirm handler.
	const [cancellingId, setCancellingId] = useState<string | null>(null);
	const alertRef = useRef<HTMLDivElement>(null);
	useEffect(() => {
		if (state && !state.ok) alertRef.current?.focus();
	}, [state]);
	// cancellingId is still the row whose Cancel failed, so the alert can name that booking.
	const failedRow = state && !state.ok ? bookings.find((row) => row.id === cancellingId) : undefined;

	return (
		<div className="grid gap-4">
			{state && !state.ok ? (
				<AlertBanner ref={alertRef} focusable id="booking-cancel-error" tone="error" title={state.message}>
					{failedRow ? <p>{`The booking for ${failedRow.context} was not cancelled.`}</p> : null}
					{state.code === "EXPIRED" ? (
						<p>
							<Link href="/sign-in">Create a new demo account</Link>
						</p>
					) : null}
				</AlertBanner>
			) : null}
			<DataTable
				caption="Upcoming"
				columns={[{ label: "Class" }, { label: "When" }, { label: "Dogs" }, { label: "With" }, { label: "Actions", srOnly: true }]}
			>
				{bookings.map((row) => {
					const inFlight = pending && cancellingId === row.id;
					return (
						<DataRow key={row.id}>
							<DataCell label="Class">
								<strong>{row.className}</strong>
								{row.ownerAttends ? <Badge tone="accent">Owner joins</Badge> : null}
								{row.cancelled ? <CancelledBadge /> : null}
							</DataCell>
							<DataCell label="When">
								<span className="tabular-nums">{row.when}</span>
							</DataCell>
							<DataCell label="Dogs">
								<BookingDogs dogs={row.dogs} />
							</DataCell>
							<DataCell label="With">{row.instructorName}</DataCell>
							<DataCell label="Actions" actions>
								{row.cancelled ? (
									<>
										<span aria-hidden="true" className="text-ink-muted">
											–
										</span>
										<span className="sr-only">None</span>
									</>
								) : (
									<ConfirmDialog
										triggerLabel={inFlight ? "Cancelling…" : "Cancel"}
										triggerVariant="danger-quiet"
										triggerSize="sm"
										triggerContext={row.context}
										triggerPending={inFlight}
										title="Cancel this booking?"
										confirmLabel="Cancel booking"
										cancelLabel="Keep booking"
										onConfirm={() => {
											setCancellingId(row.id);
											startTransition(() => dispatch(row.id));
										}}
									>
										{row.dialogBody}
									</ConfirmDialog>
								)}
							</DataCell>
						</DataRow>
					);
				})}
			</DataTable>
		</div>
	);
}
