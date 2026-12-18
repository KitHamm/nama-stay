"use client";

import { useEffect, useRef } from "react";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { Card } from "@/components/ui/Card";
import type { DemoCredentials as DemoCredentialsValues } from "@/lib/demo/create-demo-session";

type DemoCredentialsProps = { credentials: DemoCredentialsValues };

/** The show-once view of a new demo account's logins. The plain password exists only in this response. */
export function DemoCredentials({ credentials }: DemoCredentialsProps) {
	const headingRef = useRef<HTMLHeadingElement>(null);
	useEffect(() => {
		headingRef.current?.focus();
	}, []);
	// While the show-once password is on screen, ask before a reload, a closed tab or a full-page navigation discards it.
	// Client-side navigations ("Continue to my account", the header's Server Action buttons) don't fire beforeunload.
	useEffect(() => {
		function warnBeforeLeaving(event: BeforeUnloadEvent) {
			event.preventDefault();
			// Older browsers show the prompt only when returnValue is set as well.
			event.returnValue = "";
		}
		window.addEventListener("beforeunload", warnBeforeLeaving);
		return () => window.removeEventListener("beforeunload", warnBeforeLeaving);
	}, []);
	return (
		<div className="space-y-6">
			<AlertBanner tone="success" title="Your demo account is ready.">
				<p>You are signed in as the dog owner.</p>
			</AlertBanner>
			<Card>
				<h2 ref={headingRef} tabIndex={-1} className="text-2xl">
					Save these details now
				</h2>
				<p className="mt-3">
					They are shown only this once. Both logins use the same password. If you lose it, create a new demo account.
				</p>
				<p className="mt-3 font-semibold">{"Don't leave this page until you've saved these."}</p>
				<dl className="mt-5 space-y-4">
					<div>
						<dt className="text-sm text-ink-muted">Dog owner email</dt>
						<dd className="font-semibold break-all">{credentials.ownerEmail}</dd>
					</div>
					<div>
						<dt className="text-sm text-ink-muted">Studio admin email</dt>
						<dd className="font-semibold break-all">{credentials.adminEmail}</dd>
					</div>
					<div>
						<dt className="text-sm text-ink-muted">Password (both logins)</dt>
						<dd className="font-semibold break-all font-mono">{credentials.password}</dd>
					</div>
				</dl>
				<p className="mt-5 text-sm text-ink-muted">
					Switch between the two from the header at any time. The account and everything in it is deleted 24 hours after it was
					created.
				</p>
				<ButtonLink href="/account" className="mt-6">
					Continue to my account
				</ButtonLink>
			</Card>
		</div>
	);
}
