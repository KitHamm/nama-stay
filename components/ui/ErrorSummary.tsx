"use client";

import type { MouseEvent, Ref } from "react";
import { AlertBanner } from "@/components/ui/AlertBanner";

type ErrorSummaryProps = {
	errors: { fieldId: string; message: string }[];
	ref?: Ref<HTMLDivElement>;
};

/** The error summary at the top of a form. Each link moves focus to its field, as the design's pattern asks. */
export function ErrorSummary({ errors, ref }: ErrorSummaryProps) {
	const count = errors.length;
	return (
		<AlertBanner
			ref={ref}
			id="error-summary"
			focusable
			tone="error"
			title={count === 1 ? "There is 1 problem with this form." : `There are ${count} problems with this form.`}
		>
			<ul className="list-disc space-y-1 pl-5">
				{errors.map(({ fieldId, message }) => (
					<li key={fieldId}>
						<a
							href={`#${fieldId}`}
							className="font-semibold text-ink"
							onClick={(event: MouseEvent<HTMLAnchorElement>) => {
								event.preventDefault();
								document.getElementById(fieldId)?.focus();
							}}
						>
							{message}
						</a>
					</li>
				))}
			</ul>
		</AlertBanner>
	);
}
