import Image from "next/image";
import { PageHeader } from "@/components/ui/PageHeader";
import { INSTRUCTOR_IMAGE_SIZE } from "@/lib/content/image-sizes";
import { listInstructors } from "@/lib/dal/studio";
import { pageMetadata } from "@/lib/site/metadata";

export const metadata = pageMetadata({
	title: "Instructors",
	description: "Meet the four instructors at Nama-Stay, a fictional yoga studio for dogs. None of them hurry.",
	path: "/instructors",
});

export default async function InstructorsPage() {
	const instructors = await listInstructors();
	return (
		<>
			<PageHeader
				eyebrow="Instructors"
				title="Four people, very calm"
				lead="Each instructor is trained in yoga, canine handling or both. None of them hurry."
			/>
			<div className="mx-auto grid w-full max-w-6xl gap-5 px-5 pb-16 sm:grid-cols-2 lg:grid-cols-4">
				{instructors.map((instructor) => (
					<article key={instructor.slug}>
						<Image
							src={instructor.imagePath}
							alt={instructor.imageAlt}
							{...INSTRUCTOR_IMAGE_SIZE}
							className="aspect-4/5 h-auto w-full rounded-lg border border-border object-cover"
						/>
						<h2 className="mt-4 text-xl">{instructor.name}</h2>
						<p className="mt-0.5 mb-2 text-sm font-semibold text-accent">{instructor.role}</p>
						<p>{instructor.bio}</p>
					</article>
				))}
			</div>
		</>
	);
}
