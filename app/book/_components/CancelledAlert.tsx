import type { Ref } from "react";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { AlternativeSessions, type AlternativeSession } from "@/app/book/_components/AlternativeSessions";
import { SESSION_CANCELLED_MESSAGE } from "@/lib/bookings/booking-rules";
import { TIMETABLE_PATH } from "@/lib/studio/timetable";

/** "This session has been cancelled.", with the class's other sessions, or the way to the timetable when there are none. */
export function CancelledAlert({
	className,
	alternatives,
	ref,
}: {
	/** The class's name. */
	className: string;
	alternatives: AlternativeSession[];
	ref?: Ref<HTMLDivElement>;
}) {
	return (
		<>
			<AlertBanner ref={ref} focusable tone="info" title={SESSION_CANCELLED_MESSAGE} live={false}>
				{alternatives.length === 0 ? (
					<ButtonLink href={TIMETABLE_PATH} variant="secondary" size="sm">
						View timetable
					</ButtonLink>
				) : null}
			</AlertBanner>
			<AlternativeSessions className={className} alternatives={alternatives} />
		</>
	);
}
