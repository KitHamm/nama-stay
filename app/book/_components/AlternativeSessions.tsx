import { ButtonLink } from "@/components/ui/ButtonLink";
import { Card } from "@/components/ui/Card";
import { bookSessionPath } from "@/lib/bookings/links";

export type AlternativeSession = { id: string; label: string; context: string };

/** The class's other sessions with spots, each with its Book link. Nothing when there are none. */
export function AlternativeSessions({ className, alternatives }: { className: string; alternatives: AlternativeSession[] }) {
	if (alternatives.length === 0) return null;
	return (
		<Card as="div" flat>
			<h3 className="text-lg">Other {className} sessions</h3>
			<ul className="mt-3 grid gap-2">
				{alternatives.map((alternative) => (
					<li key={alternative.id} className="flex flex-wrap items-center justify-between gap-3">
						<span>{alternative.label}</span>
						<ButtonLink href={bookSessionPath(alternative.id)} variant="secondary" size="sm">
							Book
							<span className="sr-only"> {alternative.context}</span>
						</ButtonLink>
					</li>
				))}
			</ul>
		</Card>
	);
}
