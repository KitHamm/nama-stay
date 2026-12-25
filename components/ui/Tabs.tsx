"use client";

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

export type TabItem = { id: string; label: string; panel: ReactNode };
type TabsProps = {
	label: string;
	items: readonly TabItem[];
	initialId: string;
	/** Search param that holds the tab; the first tab is the default and leaves it out. */
	param: string;
};

/** The ARIA tabs pattern, styled as the design's pill tabs. Every panel stays rendered; inactive ones are hidden. */
export function Tabs({ label, items, initialId, param }: TabsProps) {
	const [active, setActive] = useState(initialId);
	const baseId = useId();
	const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

	function select(index: number, focus: boolean) {
		setActive(items[index].id);
		// Keeps the tab in the address without a navigation, so a reload stays on it.
		const url = new URL(window.location.href);
		if (index === 0) url.searchParams.delete(param);
		else url.searchParams.set(param, items[index].id);
		window.history.replaceState(null, "", url);
		if (focus) tabRefs.current[index]?.focus();
	}

	function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
		const current = items.findIndex((item) => item.id === active);
		const last = items.length - 1;
		let next: number | null = null;
		if (event.key === "ArrowRight") next = current === last ? 0 : current + 1;
		else if (event.key === "ArrowLeft") next = current === 0 ? last : current - 1;
		else if (event.key === "Home") next = 0;
		else if (event.key === "End") next = last;
		if (next === null) return;
		event.preventDefault();
		select(next, true);
	}

	return (
		<div>
			<div
				role="tablist"
				aria-label={label}
				onKeyDown={onKeyDown}
				className="inline-flex max-w-full flex-wrap gap-1 rounded-full border border-border bg-surface-sunken p-1 max-sm:rounded-xl"
			>
				{items.map((item, index) => {
					const selected = item.id === active;
					return (
						<button
							key={item.id}
							ref={(element) => {
								tabRefs.current[index] = element;
							}}
							type="button"
							role="tab"
							id={`${baseId}-tab-${item.id}`}
							aria-selected={selected}
							aria-controls={`${baseId}-panel-${item.id}`}
							tabIndex={selected ? 0 : -1}
							onClick={() => select(index, false)}
							className="min-h-11 cursor-pointer rounded-full px-4.5 text-sm font-semibold text-ink transition-colors duration-360 ease-calm hover:bg-brand-soft aria-selected:bg-surface-raised aria-selected:text-brand aria-selected:shadow-soft aria-selected:ring-2 aria-selected:ring-brand"
						>
							{item.label}
						</button>
					);
				})}
			</div>
			{items.map((item) => (
				<div
					key={item.id}
					role="tabpanel"
					id={`${baseId}-panel-${item.id}`}
					aria-labelledby={`${baseId}-tab-${item.id}`}
					tabIndex={0}
					hidden={item.id !== active}
					className="mt-6"
				>
					{item.panel}
				</div>
			))}
		</div>
	);
}
