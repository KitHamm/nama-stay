/** A horizontal rule with a label centred in it, separating two ways of doing the same thing. */
export function Divider({ children }: { children: string }) {
	return (
		<div className="my-8 flex items-center gap-4 text-sm text-ink-muted">
			<span aria-hidden="true" className="h-px flex-1 bg-border" />
			{children}
			<span aria-hidden="true" className="h-px flex-1 bg-border" />
		</div>
	);
}
