"use client";

import Link from "next/link";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Button } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/PageHeader";

// The dog pages' boundary: a read that fails shows the design's error state under the page header. Nothing about the
// error is shown or logged here: instrumentation.ts logs it on the server. The link is a way back for the new and edit
// pages, which share this boundary.
export default function DogsError({ retry }: { error: unknown; retry: () => void }) {
	return (
		<>
			<PageHeader eyebrow="My dogs" title="Your dogs" />
			<div className="mx-auto w-full max-w-6xl px-5 pb-16">
				<AlertBanner tone="error" title="We could not load your dogs.">
					<p>Try again in a moment.</p>
					<div className="flex flex-wrap items-center gap-3 pt-1.5">
						<Button variant="secondary" size="sm" onClick={() => retry()}>
							Try again
						</Button>
						<Link href="/dogs">Go to My dogs</Link>
					</div>
				</AlertBanner>
			</div>
		</>
	);
}
