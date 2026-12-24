"use client";

import { useCurrentAdminNotice } from "@/app/admin/_components/AdminNotice";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { SESSION_CANCEL_DONE_MESSAGE, SESSION_WAS_CANCELLED_MESSAGE } from "@/lib/admin/studio-rules";

/**
 * Says the session was cancelled, except right after the admin cancels it: "Session cancelled." already says so then. Any other
 * notice, such as a refusal, shows together with this one.
 */
export function CancelledSessionNotice() {
	const notice = useCurrentAdminNotice();
	if (notice?.tone === "success" && notice.message === SESSION_CANCEL_DONE_MESSAGE) return null;
	return <AlertBanner tone="info" title={SESSION_WAS_CANCELLED_MESSAGE} live={false} className="mb-6" />;
}
