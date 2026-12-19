import type { ReactNode } from "react";

type EmptyStateProps = { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode };

/** A dashed panel for "nothing to show": an optional icon, an h2, an optional explanation and an optional action. */
export function EmptyState({ icon, title, children, action }: EmptyStateProps) {
	return (
		<div className="grid justify-items-center gap-3 rounded-lg border-2 border-dashed border-border-strong bg-surface-raised px-6 py-12 text-center">
			{icon}
			<h2 className="text-xl">{title}</h2>
			{children ? <p className="max-w-md text-ink-muted">{children}</p> : null}
			{action}
		</div>
	);
}
