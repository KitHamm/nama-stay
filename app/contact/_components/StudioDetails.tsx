import { Card } from "@/components/ui/Card";
import { STUDIO_DETAILS } from "@/lib/content/contact";

/** The studio's address, hours and contact details, beside the form. Every value is fictional. */
export function StudioDetails() {
	return (
		<Card as="aside" flat aria-labelledby="studio-details-title">
			<h2 id="studio-details-title" className="mb-4 text-xl">
				Studio details
			</h2>
			<dl className="grid gap-1.5 text-sm">
				<div className="flex gap-4">
					<dt className="w-20 shrink-0 text-ink-muted">Address</dt>
					<dd className="min-w-0 font-medium">
						{STUDIO_DETAILS.addressLines.map((line) => (
							<span key={line} className="block">
								{line}
							</span>
						))}
					</dd>
				</div>
				<div className="flex gap-4">
					<dt className="w-20 shrink-0 text-ink-muted">Hours</dt>
					<dd className="min-w-0 font-medium">
						{STUDIO_DETAILS.hoursLines.map((line) => (
							<span key={line} className="block">
								{line}
							</span>
						))}
					</dd>
				</div>
				<div className="flex gap-4">
					<dt className="w-20 shrink-0 text-ink-muted">Email</dt>
					<dd className="min-w-0 font-medium">
						<a href={`mailto:${STUDIO_DETAILS.email}`}>{STUDIO_DETAILS.email}</a>
					</dd>
				</div>
				<div className="flex gap-4">
					<dt className="w-20 shrink-0 text-ink-muted">Phone</dt>
					<dd className="min-w-0 font-medium">{STUDIO_DETAILS.phone}</dd>
				</div>
			</dl>
			<figure
				role="img"
				aria-label={`Image placeholder: ${STUDIO_DETAILS.imageDescription}`}
				className="mt-5 flex aspect-16/10 flex-col justify-end gap-1 overflow-hidden rounded-md border border-border bg-linear-to-br from-brand-soft to-surface-sunken p-4 text-ink"
			>
				<span className="text-xs font-semibold tracking-eyebrow text-accent uppercase">Image placeholder</span>
				<span className="max-w-xs text-sm">{STUDIO_DETAILS.imageDescription}</span>
			</figure>
		</Card>
	);
}
