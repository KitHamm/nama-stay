import type { ReactNode } from "react";

type StatusScreenProps = { code: "404" | "500"; title: string; lead: string; children: ReactNode };

/** The 404 and error layout: a large decorative code, the h1, a lead and the actions. */
export function StatusScreen({ code, title, lead, children }: StatusScreenProps) {
	return (
		<div className="mx-auto grid w-full max-w-6xl justify-items-center gap-5 px-5 py-20 text-center">
			<span aria-hidden="true" className="font-display text-8xl leading-none font-light text-brand sm:text-9xl">
				{code}
			</span>
			<h1 className="text-3xl">{title}</h1>
			<p className="max-w-md text-lg">{lead}</p>
			<div className="flex flex-wrap justify-center gap-3">{children}</div>
		</div>
	);
}
