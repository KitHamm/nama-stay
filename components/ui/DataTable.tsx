import type { ReactNode } from "react";

export type DataColumn = { label: string; srOnly?: boolean };

/**
 * A captioned table on a raised surface. Below md each row becomes a card and each cell shows its column name (the
 * cell's data-label, styled by the cell-label utility in globals.css), so the table reads the same on a phone.
 * `captionHidden` keeps the caption for screen readers only, for a table whose visible heading is an h2 above it.
 */
export function DataTable({
	caption,
	captionHidden,
	columns,
	children,
}: {
	caption: string;
	captionHidden?: boolean;
	columns: readonly DataColumn[];
	children: ReactNode;
}) {
	return (
		<div className="rounded-lg border border-border bg-surface-raised md:overflow-hidden max-md:border-0 max-md:bg-transparent">
			<table className="w-full border-collapse text-sm max-md:block">
				<caption
					className={
						captionHidden
							? "sr-only"
							: "px-5 py-4 text-left font-display text-xl font-medium max-md:block max-md:px-0 max-md:pt-0 max-md:pb-3"
					}
				>
					{caption}
				</caption>
				<thead className="max-md:sr-only">
					<tr>
						{columns.map((column) => (
							<th
								key={column.label}
								scope="col"
								className="bg-surface-sunken px-5 py-3 text-left text-xs font-semibold tracking-wider text-ink-muted uppercase"
							>
								{column.srOnly ? <span className="sr-only">{column.label}</span> : column.label}
							</th>
						))}
					</tr>
				</thead>
				<tbody className="max-md:block">{children}</tbody>
			</table>
		</div>
	);
}

/** One table row. Below md it becomes a card. */
export function DataRow({ children }: { children: ReactNode }) {
	return (
		<tr className="max-md:mb-3.5 max-md:block max-md:rounded-lg max-md:border max-md:border-border max-md:bg-surface-raised max-md:px-4 max-md:py-2 max-md:shadow-soft">
			{children}
		</tr>
	);
}

/** A cell. `label` is its column's name, shown before it when stacked. `actions` is the trailing buttons cell. */
export function DataCell({ label, actions, children }: { label: string; actions?: boolean; children: ReactNode }) {
	if (actions) {
		return (
			<td className="border-t border-border px-5 py-3.5 text-right whitespace-nowrap max-md:mt-1.5 max-md:block max-md:px-0 max-md:pt-3 max-md:text-left">
				{children}
			</td>
		);
	}
	return (
		<td
			data-label={label}
			className="border-t border-border px-5 py-3.5 align-middle max-md:flex max-md:items-center max-md:gap-3 max-md:border-0 max-md:px-0 max-md:py-2 max-md:cell-label"
		>
			{children}
		</td>
	);
}
