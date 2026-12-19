import type { ReactNode } from "react";

/** The small accent label above a heading. */
export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
	return <p className={`text-xs font-semibold tracking-eyebrow text-accent uppercase ${className ?? ""}`}>{children}</p>;
}
