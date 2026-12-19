"use client";

import { AlertBanner } from "@/components/ui/AlertBanner";
import { Button } from "@/components/ui/Button";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { PageHeader } from "@/components/ui/PageHeader";
import { INBOX_PATH } from "@/lib/email/message";

// The inbox boundary, shared with the message page: a read that fails shows the error state under the page header.
// Nothing about the error is shown or logged here: instrumentation.ts logs it on the server.
export default function InboxError({ retry }: { error: unknown; retry: () => void }) {
	return (
		<>
			<PageHeader eyebrow="Demo inbox" title="Inbox" />
			<div className="mx-auto w-full max-w-inbox px-5 pb-16">
				<AlertBanner tone="error" title="We could not load this page.">
					<div className="flex flex-wrap gap-3 pt-1.5">
						<Button variant="secondary" size="sm" onClick={() => retry()}>
							Try again
						</Button>
						<ButtonLink href={INBOX_PATH} variant="secondary" size="sm">
							Back to inbox
						</ButtonLink>
					</div>
				</AlertBanner>
			</div>
		</>
	);
}
