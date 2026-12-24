import type { Ref } from "react";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { ButtonLink } from "@/components/ui/ButtonLink";

/** "This session has already started." with the way on to the timetable. */
export function StartedAlert({ ref }: { ref?: Ref<HTMLDivElement> }) {
	return (
		<AlertBanner ref={ref} focusable tone="info" title="This session has already started." live={false}>
			<p>Choose a later session from the timetable.</p>
			<ButtonLink href="/timetable" variant="secondary" size="sm">
				View timetable
			</ButtonLink>
		</AlertBanner>
	);
}
