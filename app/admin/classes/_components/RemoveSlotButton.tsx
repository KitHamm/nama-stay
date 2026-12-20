"use client";

import { useTransition } from "react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useAdminNotice } from "@/app/admin/classes/_components/AdminNotice";
import { removeSlot } from "@/app/actions/studio/slots";

/**
 * Remove a schedule slot from its edit dialog, behind a confirmation. The result closes the dialog and shows as a notice
 * that takes focus.
 */
export function RemoveSlotButton({ id, label, onDone }: { id: string; label: string; onDone: () => void }) {
	const showNotice = useAdminNotice();
	const [pending, startRemoving] = useTransition();
	return (
		<ConfirmDialog
			triggerLabel={pending ? "Removing…" : "Remove"}
			triggerVariant="danger-quiet"
			triggerClassName="ms-auto"
			triggerPending={pending}
			title={`Remove ${label}?`}
			confirmLabel="Remove session"
			cancelLabel="Keep session"
			onConfirm={() =>
				startRemoving(async () => {
					const result = await removeSlot(id);
					// The form dialog closes first: the page behind a modal is inert, so the notice could not take focus while it is open.
					onDone();
					showNotice(result.ok ? "success" : "error", result.message, { focus: true });
				})
			}
		>
			Upcoming sessions nobody has booked are deleted. Booked and past sessions stay on the timetable.
		</ConfirmDialog>
	);
}
