"use client";

import { useEffect } from "react";
import { markEmailRead } from "@/app/actions/inbox";

/** Marks the message read once the page has loaded: an explicit write after render, so link prefetching never does it. */
export function MarkRead({ emailId }: { emailId: string }) {
	useEffect(() => {
		// Nothing is shown either way: a failure leaves the message New, and it is marked the next time it is opened.
		markEmailRead(emailId).catch(() => undefined);
	}, [emailId]);
	return null;
}
