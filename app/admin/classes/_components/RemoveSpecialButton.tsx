"use client";

import { useTransition } from "react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useAdminNotice } from "@/app/admin/_components/AdminNotice";
import { removeSpecial } from "@/app/actions/studio/specials";
import { SPECIAL_BOOKED_REMOVE_MESSAGE } from "@/lib/admin/studio-rules";

/**
 * Remove an unbooked special from its edit dialog, behind a confirmation. The result closes the dialog and shows as a notice
 * that takes focus, except when a dog is booked, held or waiting: then the form stays open and shows it.
 */
export function RemoveSpecialButton({
	id,
	title,
	onDone,
	onBooked,
}: {
	id: string;
	title: string;
	onDone: () => void;
	onBooked: (message: string) => void;
}) {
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
					if (!result.ok && result.message === SPECIAL_BOOKED_REMOVE_MESSAGE) {
						// The special is still in the list: its form stays open, now with title and note only, and shows why.
						onBooked(result.message);
						return;
					}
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
