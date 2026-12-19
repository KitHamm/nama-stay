import type { ComponentProps } from "react";

type CardProps = ComponentProps<"div"> & {
	emphasis?: boolean;
	flat?: boolean;
	as?: "div" | "article" | "section" | "aside";
};

/**
 * A surface for grouped content. `emphasis` gives the brand-coloured outline for the one card a page is about.
 * `flat` drops the shadow, for a card the design draws without one.
 * `as="article"` renders the same surface as an article, for a card that is a self-contained piece of content.
 * `as="section"` is for a card that is a named region of the page, labelled with `aria-labelledby`.
 * `as="aside"` is for a card that is complementary to the page's main content, labelled with `aria-labelledby`.
 */
export function Card({ emphasis, flat, as = "div", className, ...rest }: CardProps) {
	const Tag = as;
	return (
		<Tag
			className={`rounded-lg bg-surface-raised p-6 ${flat ? "" : "shadow-soft"} ${emphasis ? "border-2 border-brand" : "border border-border"} ${className ?? ""}`}
			{...rest}
		/>
	);
}
