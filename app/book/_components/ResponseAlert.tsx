import Link from "next/link";
import type { Ref } from "react";
import type { ResponseError, ResponseErrorPayload } from "@kithamm/action-response";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { problemCopy } from "@/lib/bookings/booking-copy";
import { problemOf, type BookingProblemPayload } from "@/lib/bookings/booking-rules";

/**
 * The alert for a refused or failed booking, join, claim or decline. A refusal with a problem shows that problem's copy;
 * anything else shows the server's message, with the sign-in link when the demo has expired.
 */
export function ResponseAlert({
	response,
	id,
	ref,
}: {
	response: ResponseError | ResponseErrorPayload<BookingProblemPayload>;
	id: string;
	ref?: Ref<HTMLDivElement>;
}) {
	const problem = problemOf(response);
	if (problem) {
		const copy = problemCopy(problem);
		return (
			<AlertBanner ref={ref} focusable live={false} id={id} tone={copy.tone} title={copy.title}>
				{copy.body ? <p>{copy.body}</p> : null}
			</AlertBanner>
		);
	}
	return (
		<AlertBanner ref={ref} focusable live={false} id={id} tone="error" title={response.message}>
			{response.code === "EXPIRED" ? (
				<p>
					<Link href="/sign-in">Create a new demo account</Link>
				</p>
			) : null}
		</AlertBanner>
	);
}
