import Link from "next/link";
import type { ReactNode } from "react";
import { BackIcon } from "@/components/ui/icons";

export function DogFormPage({ title, children }: { title: string; children: ReactNode }) {
	return (
		<div className="mx-auto w-full max-w-xl px-5 pt-10 pb-16">
			<nav aria-label="Breadcrumb" className="mb-4 text-sm">
				<Link href="/dogs" className="inline-flex min-h-11 items-center gap-1.5">
					<BackIcon className="size-4" />
					My dogs
				</Link>
			</nav>
			<h1 className="mb-8 text-3xl break-words sm:text-4xl">{title}</h1>
			{children}
		</div>
	);
}
