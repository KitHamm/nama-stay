import type { ComponentProps } from "react";

type CardProps = ComponentProps<"div"> & { emphasis?: boolean };

/** A surface for grouped content. `emphasis` gives the brand-coloured outline for the one card a page is about. */
export function Card({ emphasis, className, ...rest }: CardProps) {
	return (
		<div
			className={`rounded-lg bg-surface-raised p-6 shadow-soft ${emphasis ? "border-2 border-brand" : "border border-border"} ${className ?? ""}`}
			{...rest}
		/>
	);
}
