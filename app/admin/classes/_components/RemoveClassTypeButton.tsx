"use client";

import { useTransition } from "react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useAdminNotice } from "@/app/admin/classes/_components/AdminNotice";
import { removeClassType } from "@/app/actions/studio/class-types";

/** Remove, behind a confirmation. The result shows as a notice that takes focus, since the button is gone afterwards. */
export function RemoveClassTypeButton({ id, name }: { id: string; name: string }) {
	const showNotice = useAdminNotice();
	const [pending, startRemoving] = useTransition();
	return (
		<ConfirmDialog
			triggerLabel={pending ? "Removing…" : "Remove"}
			triggerVariant="danger-quiet"
			triggerSize="sm"
			triggerContext={name}
			triggerPending={pending}
			title={`Remove ${name}?`}
			confirmLabel="Remove class type"
			cancelLabel="Keep class type"
			onConfirm={() =>
				startRemoving(async () => {
					const result = await removeClassType(id);
					showNotice(result.ok ? "success" : "error", result.message, { focus: true });
				})
			}
		>
			It will no longer be offered or listed. Sessions already on the timetable stay.
		</ConfirmDialog>
	);
}
