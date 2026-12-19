import type { ReactNode } from "react";

export type BadgeTone = "brand" | "info" | "accent";

// Static class strings, so Tailwind sees every class. Each pair meets AA for small bold text.
const TONES: Record<BadgeTone, string> = {
	brand: "bg-brand-soft text-ink",
	info: "bg-info-soft text-info",
	accent: "bg-accent-soft text-accent",
};

/** A small label: a class's duration (info), capacity (brand) or "Owner joins" (accent). */
export function Badge({ tone = "brand", children }: { tone?: BadgeTone; children: ReactNode }) {
	return (
		<span className={`inline-flex max-w-full items-center gap-1.5 rounded-sm px-2.5 py-0.5 text-xs font-semibold ${TONES[tone]}`}>
			{children}
		</span>
	);
}
