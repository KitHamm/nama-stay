import { ClassFilter } from "@/app/timetable/_components/ClassFilter";
import { TimetableStatusRegion } from "@/app/timetable/_components/TimetableStatus";
import { Badge } from "@/components/ui/Badge";
import { PageHeader } from "@/components/ui/PageHeader";
import { listClassTypes } from "@/lib/dal/studio";
import { SPOTS_TONE } from "@/lib/studio/timetable";

// The header, filter and key sit in the layout, above the page's loading boundary, so a filter change reloads only the week.
export default async function TimetableLayout({ children }: LayoutProps<"/timetable">) {
	const classTypes = await listClassTypes();
	return (
		<TimetableStatusRegion>
			<PageHeader eyebrow="Timetable" title="The next seven days" lead="Pick a session and book your dogs in. Places are limited." />
			<div className="mx-auto w-full max-w-6xl px-5">
				<div className="mb-6 flex flex-wrap items-end justify-between gap-4">
					<ClassFilter options={classTypes.map(({ slug, name }) => ({ slug, name }))} />
					<ul aria-label="Key" className="flex flex-wrap gap-x-4 gap-y-2">
						<li>
							<Badge tone={SPOTS_TONE.open}>Spots left</Badge>
						</li>
						<li>
							<Badge tone={SPOTS_TONE.almost}>Almost full</Badge>
						</li>
						<li>
							<Badge tone={SPOTS_TONE.full}>Full</Badge>
						</li>
					</ul>
				</div>
			</div>
			{children}
		</TimetableStatusRegion>
	);
}
