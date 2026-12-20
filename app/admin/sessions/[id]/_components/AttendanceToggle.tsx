"use client";

import { useOptimistic, useState, useTransition } from "react";
import { markAttendance } from "@/app/actions/attendance";
import { ErrorIcon } from "@/components/ui/icons";
import type { Attendance } from "@/lib/prisma";

type Props = { bookingDogId: string; dogName: string; mark: Attendance | null; disabled: boolean };

const BUTTON =
	"min-h-11 min-w-11 cursor-pointer bg-surface-raised px-3.5 text-sm font-semibold text-ink not-aria-pressed:enabled:hover:bg-brand-soft focus-visible:-outline-offset-3 disabled:cursor-not-allowed disabled:bg-surface-sunken disabled:text-ink-muted";

/** Present and Absent for one booked dog. It saves at once; pressing the active choice again clears the mark. */
export function AttendanceToggle({ bookingDogId, dogName, mark, disabled }: Props) {
	// Shows the press at once; when the action ends, the revalidated page's mark replaces it, so a failure reverts.
	const [optimisticMark, setOptimisticMark] = useOptimistic(mark);
	const [failed, setFailed] = useState(false);
	const [, startTransition] = useTransition();
	function choose(choice: Attendance) {
		// Pressing the active choice again clears the mark.
		const next = optimisticMark === choice ? null : choice;
		setFailed(false);
		startTransition(async () => {
			setOptimisticMark(next);
			// A dropped connection throws rather than returning a failure: show the same inline message.
			try {
				const result = await markAttendance(bookingDogId, next);
				if (!result.ok) setFailed(true);
			} catch {
				setFailed(true);
			}
		});
	}
	return (
		<>
			<div
				role="group"
				aria-label={`Attendance for ${dogName}`}
				className="inline-flex overflow-hidden rounded-full border-2 border-border-strong"
			>
				<button
					type="button"
					aria-pressed={optimisticMark === "PRESENT"}
					disabled={disabled}
					aria-describedby={disabled ? "attendance-hint" : undefined}
					onClick={() => choose("PRESENT")}
					className={`${BUTTON} aria-pressed:bg-brand aria-pressed:text-brand-contrast`}
				>
					Present
				</button>
				<button
					type="button"
					aria-pressed={optimisticMark === "ABSENT"}
					disabled={disabled}
					aria-describedby={disabled ? "attendance-hint" : undefined}
					onClick={() => choose("ABSENT")}
					className={`${BUTTON} border-l-2 border-border-strong aria-pressed:bg-ink-muted aria-pressed:text-brand-contrast`}
				>
					Absent
				</button>
			</div>
			{failed ? (
				<p role="alert" className="mt-1.5 flex items-start gap-1.5 text-sm font-medium text-danger">
					<ErrorIcon className="mt-0.5 size-4.5 shrink-0" />
					<span>{`Attendance for ${dogName} wasn't saved. Try again.`}</span>
				</p>
			) : null}
		</>
	);
}
