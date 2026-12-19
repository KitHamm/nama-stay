import Link from "next/link";
import type { ReactNode } from "react";
import { BackIcon } from "@/components/ui/icons";

/** The Book a session page's frame: a breadcrumb back to the timetable, the title, then the summary and the form. */
export function BookPageFrame({ children }: { children: ReactNode }) {
	return (
		<div className="mx-auto w-full max-w-narrow px-5 pt-10 pb-16">
			<nav aria-label="Breadcrumb" className="mb-4 text-sm">
				<Link href="/timetable" className="inline-flex min-h-11 items-center gap-1.5">
					<BackIcon className="size-4" />
					Back to timetable
				</Link>
			</nav>
			<h1 className="mb-6 text-3xl sm:text-4xl">Book a session</h1>
			<div className="grid gap-6">{children}</div>
		</div>
	);
}
