"use client";

import { useTransition } from "react";
import { cancelSession } from "@/app/actions/studio/sessions";
import { useAdminNotice } from "@/app/admin/_components/AdminNotice";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";

/**
 * Cancels the whole session, behind a confirmation. The result shows as a notice that takes focus, below the header where
 * the notice belongs.
 */
export function CancelSessionButton({ sessionId, dialogBody }: { sessionId: string; dialogBody: string }) {
	const showNotice = useAdminNotice();
	const [pending, startCancelling] = useTransition();
	return (
		<ConfirmDialog
			triggerLabel={pending ? "Cancelling…" : "Cancel session"}
			triggerVariant="danger-quiet"
			triggerSize="sm"
			triggerPending={pending}
			title="Cancel this session?"
			confirmLabel="Cancel session"
			cancelLabel="Keep session"
			onConfirm={() =>
				startCancelling(async () => {
					const result = await cancelSession(sessionId);
					showNotice(result.ok ? "success" : "error", result.message, { focus: true });
				})
			}
		>
			{dialogBody}
		</ConfirmDialog>
	);
}
