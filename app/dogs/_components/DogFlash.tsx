"use client";

import { useEffect } from "react";
import { LiveStatus } from "@/components/LiveStatus";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { DOG_FLASH_COOKIE, DOG_FLASH_PATH } from "@/lib/dogs/flash";

/**
 * The success notice after a dog action. Shown once: it deletes its cookie on mount, so a refresh or a later visit to My
 * dogs doesn't repeat it. The banner has no live role; the layout's live region announces the text instead.
 */
export function DogFlash({ message }: { message: string }) {
	useEffect(() => {
		document.cookie = `${DOG_FLASH_COOKIE}=; Max-Age=0; Path=${DOG_FLASH_PATH}; SameSite=Lax`;
	}, []);
	return (
		<div className="mb-6">
			<AlertBanner tone="success" title={message} live={false} />
			<LiveStatus text={message} />
		</div>
	);
}
