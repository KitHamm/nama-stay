"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { leaveWaitlist } from "@/app/actions/waitlist";
import { BookingDogs } from "@/app/account/_components/BookingDogs";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { DataCell, DataRow, DataTable } from "@/components/ui/DataTable";

export type WaitlistRow = {
	id: string;
	className: string;
	ownerAttends: boolean;
	when: string;
	/** Screen-reader context for the buttons, e.g. "Biscuit, Doga, Sun 20 Dec at 10:00". */
	context: string;
	dog: { id: string; name: string; avatar: number };
	/** "Number 1 in line" or "Held until 16:30". */
	status: string;
	/** The booking page, for a held spot. Null while the dog waits in line. */
	claimHref: string | null;
};

/** The owner's waitlist places: waiting dogs can leave, a held spot is claimed or given up on its booking page. */
export function WaitlistTable({ rows }: { rows: WaitlistRow[] }) {
	const [state, formAction, pending] = useActionState(leaveWaitlist, undefined);
	// Which row's Leave started the action in flight, so only that button shows busy. Set in the form's submit handler.
	const [leavingId, setLeavingId] = useState<string | null>(null);
	const alertRef = useRef<HTMLDivElement>(null);
	useEffect(() => {
		if (state && !state.ok) alertRef.current?.focus();
	}, [state]);
	// leavingId is still the row whose Leave failed, so the alert can name that place.
	const failedRow = state && !state.ok ? rows.find((row) => row.id === leavingId) : undefined;

	return (
		<div className="grid gap-4">
			{state && !state.ok ? (
				<AlertBanner ref={alertRef} focusable id="waitlist-leave-error" tone="error" title={state.message}>
					{failedRow ? <p>{`The place for ${failedRow.context} was not removed.`}</p> : null}
					{state.code === "EXPIRED" ? (
						<p>
							<Link href="/sign-in">Create a new demo account</Link>
						</p>
					) : null}
				</AlertBanner>
			) : null}
			<DataTable
				caption="Waitlist"
				columns={[{ label: "Class" }, { label: "When" }, { label: "Dog" }, { label: "Status" }, { label: "Actions", srOnly: true }]}
			>
				{rows.map((row) => {
					const inFlight = pending && leavingId === row.id;
					return (
						<DataRow key={row.id}>
							<DataCell label="Class">
								<strong>{row.className}</strong>
								{row.ownerAttends ? <Badge tone="accent">Owner joins</Badge> : null}
							</DataCell>
							<DataCell label="When">
								<span className="tabular-nums">{row.when}</span>
							</DataCell>
							<DataCell label="Dog">
								<BookingDogs dogs={[row.dog]} />
							</DataCell>
							<DataCell label="Status">
								<Badge tone={row.claimHref ? "warning" : "muted"}>{row.status}</Badge>
							</DataCell>
							<DataCell label="Actions" actions>
								{row.claimHref ? (
									<ButtonLink href={row.claimHref} size="sm">
										Claim spot
										<span className="sr-only"> {row.context}</span>
									</ButtonLink>
								) : (
									<form action={formAction} onSubmit={() => setLeavingId(row.id)}>
										<input type="hidden" name="entry" value={row.id} />
										<Button type="submit" variant="danger-quiet" size="sm" pending={inFlight}>
											{inFlight ? "Leaving…" : "Leave"}
											{inFlight ? null : <span className="sr-only"> the waitlist: {row.context}</span>}
										</Button>
									</form>
								)}
							</DataCell>
						</DataRow>
					);
				})}
			</DataTable>
		</div>
	);
}
