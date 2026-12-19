"use client";

import { useEffect, useRef, useState } from "react";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Button } from "@/components/ui/Button";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { Card } from "@/components/ui/Card";
import type { DemoCredentials as DemoCredentialsValues } from "@/lib/demo/create-demo-session";

type DemoCredentialsProps = {
	credentials: DemoCredentialsValues;
	/** A safe owner path to return to, such as the booking page the visitor came from. */
	continueHref?: string;
};

/** The show-once view of a new demo account's logins. The plain password exists only in this response. */
export function DemoCredentials({ credentials, continueHref }: DemoCredentialsProps) {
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
	// Empty until the first copy; the status region stays mounted so screen readers announce the change politely.
	const [copyStatus, setCopyStatus] = useState("");
	async function copyPassword() {
		try {
			await navigator.clipboard.writeText(credentials.password);
			setCopyStatus("Password copied.");
		} catch {
			// Any failure means the same to the visitor (permission refused, no clipboard API outside a secure context):
			// the value is still selectable by hand.
			setCopyStatus("Couldn't copy the password. Select it and copy it yourself.");
		}
	}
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
						<dd className="font-semibold break-all select-all">{credentials.ownerEmail}</dd>
					</div>
					<div>
						<dt className="text-sm text-ink-muted">Studio admin email</dt>
						<dd className="font-semibold break-all select-all">{credentials.adminEmail}</dd>
					</div>
					<div>
						<dt className="text-sm text-ink-muted">Password (both logins)</dt>
						<dd className="font-semibold break-all select-all font-mono">{credentials.password}</dd>
					</div>
				</dl>
				<div className="mt-4 flex flex-wrap items-center gap-3">
					<Button
						variant="secondary"
						size="sm"
						onClick={() => {
							void copyPassword();
						}}
					>
						Copy password
					</Button>
					<p role="status" className="text-sm text-ink-muted">
						{copyStatus}
					</p>
				</div>
				<p className="mt-5 text-sm text-ink-muted">
					Switch between the two from the header at any time. The account and everything in it is deleted 24 hours after it was
					created.
				</p>
				<ButtonLink href={continueHref ?? "/account"} className="mt-6">
					{continueHref ? "Continue where you left off" : "Continue to my account"}
				</ButtonLink>
			</Card>
		</div>
	);
}
