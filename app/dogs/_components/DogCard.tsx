import { DogAvatar } from "@/components/DogAvatar";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { Card } from "@/components/ui/Card";
import type { OwnerDog } from "@/lib/dal/dogs";
import { formatDogAge } from "@/lib/dogs/dog-rules";

/** One dog on My dogs. The avatar is decorative: the name is next to it. Notes are plain text, line breaks kept. */
export function DogCard({ dog }: { dog: OwnerDog }) {
	const headingId = `dog-${dog.id}`;
	const notesTone = dog.notes ? "text-ink" : "text-ink-muted";
	return (
		<Card as="article" aria-labelledby={headingId} className="grid content-start gap-4">
			<div className="flex items-center gap-4">
				<DogAvatar avatar={dog.avatar} size="lg" />
				<div className="min-w-0">
					<h2 id={headingId} className="text-xl break-words">
						{dog.name}
					</h2>
					<p className="text-sm text-ink-muted">{`${dog.breed}, ${formatDogAge(dog.ageYears)}`}</p>
				</div>
			</div>
			<p className={`border-t border-border pt-3 text-sm break-words whitespace-pre-line ${notesTone}`}>{dog.notes ?? "No notes."}</p>
			<ButtonLink href={`/dogs/${dog.id}/edit`} variant="secondary" size="sm" className="justify-self-start">
				Edit<span className="sr-only"> {dog.name}</span>
			</ButtonLink>
		</Card>
	);
}
