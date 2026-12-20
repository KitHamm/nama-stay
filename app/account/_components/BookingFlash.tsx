"use client";

import { useEffect } from "react";
import { LiveStatus } from "@/components/LiveStatus";
import { AlertBanner } from "@/components/ui/AlertBanner";
import type { BookingFlashMessage } from "@/lib/bookings/flash";
import { BOOKING_FLASH_COOKIE, BOOKING_FLASH_PATH } from "@/lib/bookings/flash";

/**
 * The notice after a booking action. Shown once: it deletes its cookie on mount, so a refresh doesn't repeat it. The
 * banner has no live role; the layout's live region announces the text instead.
 */
export function BookingFlash({ message }: { message: BookingFlashMessage }) {
	useEffect(() => {
		document.cookie = `${BOOKING_FLASH_COOKIE}=; Max-Age=0; Path=${BOOKING_FLASH_PATH}; SameSite=Lax`;
	}, []);
	return (
		<div className="mb-6">
			<AlertBanner tone={message.tone} title={message.title} live={false}>
				{message.body ? <p>{message.body}</p> : null}
			</AlertBanner>
			<LiveStatus text={[message.title, message.body].filter(Boolean).join(" ")} />
		</div>
	);
}
