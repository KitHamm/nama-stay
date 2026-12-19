import { TIMETABLE_DAYS } from "@/lib/studio/timetable";

// The week's skeleton. The header and filter are in the layout, so only the week is replaced while it loads.
export default function TimetableLoading() {
	return (
		<div role="status" aria-busy="true" aria-live="polite" className="mx-auto w-full max-w-6xl px-5 pb-16">
			<span className="sr-only">Loading</span>
			<div className="grid gap-6 lg:grid-cols-7 lg:gap-3.5">
				{Array.from({ length: TIMETABLE_DAYS }, (_, day) => (
					<div key={day} className="grid gap-3">
						<span className="block h-6.5 w-3/5 rounded-sm bg-surface-sunken motion-safe:animate-pulse" />
						<span className="block h-24 rounded-lg bg-surface-sunken motion-safe:animate-pulse" />
						<span className="block h-18 rounded-lg bg-surface-sunken motion-safe:animate-pulse" />
					</div>
				))}
			</div>
		</div>
	);
}
