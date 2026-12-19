import { PageHeader } from "@/components/ui/PageHeader";
import { PlusIcon } from "@/components/ui/icons";
import { FAQ_ITEMS } from "@/lib/content/faq";
import { pageMetadata } from "@/lib/site/metadata";

export const metadata = pageMetadata({
	title: "FAQ",
	description:
		"Questions about Nama-Stay's dog yoga classes, answered plainly: poses, experience, what to bring, treats and vaccinations.",
	path: "/faq",
});

/**
 * Native disclosures: the browser handles the keyboard, the expanded state for screen readers and use without JavaScript,
 * and several answers can be open at once.
 */
export default function FaqPage() {
	return (
		<>
			<PageHeader eyebrow="FAQ" title="Questions, answered plainly" />
			<div className="mx-auto w-full max-w-narrow px-5 pb-16">
				<div className="border-t border-border">
					{FAQ_ITEMS.map((item) => (
						<details key={item.id} id={item.id} className="group border-b border-border">
							<summary className="flex min-h-14 cursor-pointer items-center justify-between gap-4 px-1 py-3 font-display text-lg font-semibold text-ink hover:text-brand">
								<span>{item.question}</span>
								<PlusIcon className="size-5.5 shrink-0 transition-transform duration-360 ease-calm group-open:rotate-45" />
							</summary>
							<div className="max-w-2xl px-1 pb-5">
								<p>{item.answer}</p>
							</div>
						</details>
					))}
				</div>
			</div>
		</>
	);
}
