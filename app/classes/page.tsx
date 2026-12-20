import Image from "next/image";
import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { Card } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/PageHeader";
import { CLASS_IMAGE_SIZE } from "@/lib/content/image-sizes";
import { listClassTypes } from "@/lib/dal/studio";
import { pageMetadata } from "@/lib/site/metadata";
import { capacityLabel, ownerLabel } from "@/lib/studio/class-facts";
import { timetableHref } from "@/lib/studio/timetable";

export const metadata = pageMetadata({
	title: "Classes",
	description: "Four small, slow classes for dogs: Puppy Flow, Senior Dog Gentle Stretch, Anxious Dog Calm Class and Doga.",
	path: "/classes",
});

/** Each class has its own anchor (/classes#puppy-flow), which the Home cards link to. */
export default async function ClassesPage() {
	const classTypes = await listClassTypes();
	return (
		<>
			<PageHeader
				eyebrow="Classes"
				title="Four classes, one pace"
				lead="Every class is small and slow. Pick the one that suits your dog. If unsure, write to us."
			/>
			<div className="mx-auto grid w-full max-w-6xl gap-6 px-5 pb-16">
				{classTypes.map((c) => (
					<Card
						as="article"
						key={c.slug}
						id={c.slug}
						aria-labelledby={`${c.slug}-title`}
						className="grid gap-5 md:grid-cols-2 md:items-start"
					>
						<div className="grid content-start gap-4">
							<h2 id={`${c.slug}-title`} className="text-2xl">
								{c.name}
							</h2>
							<p>{c.blurb}</p>
							<dl className="grid gap-1.5 text-sm">
								{/* Who-for is optional for admin-added classes, stored as "". */}
								{c.whoFor ? (
									<div className="flex gap-4">
										<dt className="w-20 shrink-0 text-ink-muted">For</dt>
										<dd className="font-medium">{c.whoFor}</dd>
									</div>
								) : null}
								<div className="flex gap-4">
									<dt className="w-20 shrink-0 text-ink-muted">Duration</dt>
									<dd className="font-medium">{`${c.durationMinutes} minutes`}</dd>
								</div>
								<div className="flex gap-4">
									<dt className="w-20 shrink-0 text-ink-muted">Capacity</dt>
									<dd className="font-medium">{capacityLabel(c)}</dd>
								</div>
								<div className="flex gap-4">
									<dt className="w-20 shrink-0 text-ink-muted">Owner</dt>
									<dd className="font-medium">{ownerLabel(c)}</dd>
								</div>
							</dl>
							<div className="flex flex-wrap gap-1.5">{c.ownerAttends ? <Badge tone="accent">Owner joins</Badge> : null}</div>
							<ButtonLink href={timetableHref(c.slug)} variant="secondary" className="justify-self-start">
								See sessions<span className="sr-only"> for {c.name}</span>
							</ButtonLink>
						</div>
						<Image
							src={c.imagePath}
							alt={c.imageAlt}
							{...CLASS_IMAGE_SIZE}
							className="aspect-16/10 h-auto w-full rounded-sm border border-border object-cover"
						/>
					</Card>
				))}
			</div>
		</>
	);
}
