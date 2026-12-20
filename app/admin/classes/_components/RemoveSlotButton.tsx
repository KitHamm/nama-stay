"use client";

import { useTransition } from "react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useAdminNotice } from "@/app/admin/classes/_components/AdminNotice";
import { removeSlot } from "@/app/actions/studio/slots";

/** Remove a schedule row, behind a confirmation. The result shows as a notice that takes focus. */
export function RemoveSlotButton({ id, label }: { id: string; label: string }) {
	const showNotice = useAdminNotice();
	const [pending, startRemoving] = useTransition();
	return (
		<ConfirmDialog
			triggerLabel={pending ? "Removing…" : "Remove"}
			triggerVariant="danger-quiet"
			triggerSize="sm"
			triggerContext={label}
			triggerPending={pending}
			title={`Remove ${label}?`}
			confirmLabel="Remove session"
			cancelLabel="Keep session"
			onConfirm={() =>
				startRemoving(async () => {
					const result = await removeSlot(id);
					showNotice(result.ok ? "success" : "error", result.message, { focus: true });
				})
			}
		>
			Upcoming sessions nobody has booked are deleted. Booked and past sessions stay on the timetable.
		</ConfirmDialog>
	);
}
