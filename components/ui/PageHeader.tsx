import type { ReactNode } from "react";
import { Eyebrow } from "@/components/ui/Eyebrow";

type PageHeaderProps = { eyebrow?: string; title: string; lead?: ReactNode };

/** The page head: an optional eyebrow, the h1 and a lead, in the wide container. */
export function PageHeader({ eyebrow, title, lead }: PageHeaderProps) {
	return (
		<header className="mx-auto w-full max-w-6xl px-5 pt-12 pb-8">
			{eyebrow ? <Eyebrow>{eyebrow}</Eyebrow> : null}
			<h1 className="mt-2 text-3xl sm:text-4xl">{title}</h1>
			{lead ? <p className="mt-4 max-w-2xl text-lg">{lead}</p> : null}
		</header>
	);
}
