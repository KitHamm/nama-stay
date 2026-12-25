"use client";

import { useTransition } from "react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useAdminNotice } from "@/app/admin/_components/AdminNotice";
import { removeSpecial } from "@/app/actions/studio/specials";

/**
 * Remove an unbooked special from its edit dialog, behind a confirmation. The result closes the dialog and shows as a notice
 * that takes focus.
 */
export function RemoveSpecialButton({ id, title, onDone }: { id: string; title: string; onDone: () => void }) {
	const showNotice = useAdminNotice();
	const [pending, startRemoving] = useTransition();
	return (
		<ConfirmDialog
			triggerLabel={pending ? "Removing…" : "Remove"}
			triggerVariant="danger-quiet"
			triggerClassName="ms-auto"
			triggerPending={pending}
			title={`Remove ${title}?`}
			confirmLabel="Remove special session"
			cancelLabel="Keep special session"
			onConfirm={() =>
				startRemoving(async () => {
					const result = await removeSpecial(id);
					// The form dialog closes first: the page behind a modal is inert, so the notice could not take focus while it is open.
					onDone();
					showNotice(result.ok ? "success" : "error", result.message, { focus: true });
				})
			}
		>
			It is deleted and leaves the timetable. This cannot be undone.
		</ConfirmDialog>
	);
}
