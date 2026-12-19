import { TIMETABLE_DAYS } from "@/lib/studio/timetable";

// The week's skeleton. The header and filter are in the layout, so only the week is replaced while it loads.
// Sizes follow the real week: the day heading is two lines from xl (the date sits under the weekday), and a session card is
// about 152px tall (144px at xl, where it has less padding). Two cards sit side by side from md to xl, as on the page.
export default function TimetableLoading() {
	return (
		<div role="status" aria-busy="true" aria-live="polite" className="mx-auto w-full max-w-6xl px-5 pb-16">
			<span className="sr-only">Loading</span>
			<div className="grid gap-6 xl:grid-cols-7 xl:gap-3.5">
				{Array.from({ length: TIMETABLE_DAYS }, (_, day) => (
					<div key={day} className="min-w-0">
						<div className="mb-3.5 grid border-b border-border pb-2">
							<span className="block h-7 w-3/5 rounded-sm bg-surface-sunken motion-safe:animate-pulse" />
							<span className="hidden h-5 w-2/5 rounded-sm bg-surface-sunken motion-safe:animate-pulse xl:block" />
						</div>
						<div className="grid gap-3 md:max-xl:grid-cols-2">
							<span className="block h-38 rounded-md bg-surface-sunken motion-safe:animate-pulse xl:h-36" />
							<span className="block h-38 rounded-md bg-surface-sunken motion-safe:animate-pulse xl:h-36" />
						</div>
					</div>
				))}
			</div>
		</div>
	);
}
