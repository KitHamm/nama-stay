import type { ReactNode } from "react";

type AdminHeaderProps = {
	title: string;
	lead?: string;
	/** Shown under the lead. */
	details?: ReactNode;
	children?: ReactNode;
	/** Replaces the top padding (pt-8). */
	topClassName?: string;
};

/** An admin page's head: the h1 (with an optional muted line under it) and, beside it, actions or stats. */
export function AdminHeader({ title, lead, details, children, topClassName = "pt-8" }: AdminHeaderProps) {
	return (
		<header className={`mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 px-5 pb-6 ${topClassName}`}>
			<div className="min-w-0">
				<h1 className="font-sans text-2xl font-bold tracking-tight wrap-anywhere">{title}</h1>
				{lead ? <p className="mt-1 text-ink-muted">{lead}</p> : null}
				{details}
			</div>
			{children}
		</header>
	);
}
