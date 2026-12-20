"use client";

import { AlertBanner } from "@/components/ui/AlertBanner";
import { Button } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/PageHeader";

// The My bookings boundary: a read that fails shows the error state under the page header. Nothing about the error is
// shown or logged here: instrumentation.ts logs it on the server.
export default function AccountError({ retry }: { error: unknown; retry: () => void }) {
	return (
		<>
			<PageHeader title="My bookings" />
			<div className="mx-auto w-full max-w-6xl px-5 pb-16">
				<AlertBanner tone="error" title="We could not load your bookings.">
					<p>Nothing has been changed. Check your connection and try again.</p>
					<div className="flex flex-wrap items-center gap-3 pt-1.5">
						<Button variant="secondary" size="sm" onClick={() => retry()}>
							Try again
						</Button>
					</div>
				</AlertBanner>
			</div>
		</>
	);
}
