import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { firstSentence } from "@/lib/studio/class-facts";
import type { StudioClassType } from "@/lib/studio/template";

type ClassCardProps = { classType: StudioClassType };

/** One class on Home: the whole card links to its section on Classes. */
export function ClassCard({ classType }: ClassCardProps) {
	return (
		<Link
			href={`/classes#${classType.slug}`}
			className="flex flex-col gap-3 rounded-lg border border-border bg-surface-raised p-6 text-ink no-underline shadow-soft transition duration-360 ease-calm hover:-translate-y-0.5 hover:text-ink hover:shadow-raised"
		>
			<h3 className="text-xl">{classType.name}</h3>
			<p>{firstSentence(classType.blurb)}</p>
			<div className="mt-auto flex flex-wrap gap-1.5">
				<Badge tone="info">{classType.durationMinutes} min</Badge>
				<Badge>Up to {classType.capacity}</Badge>
				{classType.ownerAttends ? <Badge tone="accent">Owner joins</Badge> : null}
			</div>
		</Link>
	);
}
