"use client";

import { useEffect, useState } from "react";
import { LiveStatus } from "@/components/LiveStatus";
import { AlertBanner } from "@/components/ui/AlertBanner";
import type { BookingFlashMessage } from "@/lib/bookings/flash";
import { BOOKING_FLASH_COOKIE, BOOKING_FLASH_PATH } from "@/lib/bookings/flash";

/**
 * The notice after a booking action. Shown once: it deletes its cookie on mount, so a refresh doesn't repeat it. The
 * banner has no live role; the layout's live region announces the text instead.
 */
export function BookingFlash({ message }: { message: BookingFlashMessage }) {
	const text = [message.title, message.body].filter(Boolean).join(" ");
	// The text reaches the live region a moment after mount. A repeated identical flash otherwise batches with the
	// previous instance's clear and the region never changes, so screen readers would not announce it.
	const [announced, setAnnounced] = useState("");
	useEffect(() => {
		document.cookie = `${BOOKING_FLASH_COOKIE}=; Max-Age=0; Path=${BOOKING_FLASH_PATH}; SameSite=Lax`;
	}, []);
	useEffect(() => {
		const timer = setTimeout(() => setAnnounced(text), 100);
		return () => clearTimeout(timer);
	}, [text]);
	return (
		<div className="mb-6">
			<AlertBanner tone={message.tone} title={message.title} live={false}>
				{message.body ? <p>{message.body}</p> : null}
			</AlertBanner>
			<LiveStatus text={announced} />
		</div>
	);
}
