"use client";

import { useTransition } from "react";
import { cancelBookingAsStudio } from "@/app/actions/studio/bookings";
import { useAdminNotice } from "@/app/admin/_components/AdminNotice";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";

/**
 * Cancels a whole booking, behind a confirmation. The result shows as a notice that takes focus, since the row may be gone
 * afterwards.
 */
export function CancelBookingButton({ bookingId, context, dialogBody }: { bookingId: string; context: string; dialogBody: string }) {
	const showNotice = useAdminNotice();
	const [pending, startCancelling] = useTransition();
	return (
		<ConfirmDialog
			triggerLabel={pending ? "Cancelling…" : "Cancel booking"}
			triggerVariant="danger-quiet"
			triggerSize="sm"
			triggerContext={context}
			triggerPending={pending}
			title="Cancel this booking?"
			confirmLabel="Cancel booking"
			cancelLabel="Keep booking"
			onConfirm={() =>
				startCancelling(async () => {
					const result = await cancelBookingAsStudio(bookingId);
					showNotice(result.ok ? "success" : "error", result.message, { focus: true });
				})
			}
		>
			{dialogBody}
		</ConfirmDialog>
	);
}
