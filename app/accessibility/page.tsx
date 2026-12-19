import { PageHeader } from "@/components/ui/PageHeader";
import { pageMetadata } from "@/lib/site/metadata";
import { sourceIssuesUrl } from "@/lib/site/source-code";

export const metadata = pageMetadata({
	title: "Accessibility statement",
	description: "How Nama-Stay aims to meet WCAG 2.2 AA, how it is tested, and how to report a problem.",
	path: "/accessibility",
});

/** The accessibility statement. Problems go to the source repository's issues when it is public, otherwise to kitmakesthings.com. */
export default function AccessibilityPage() {
	const issues = sourceIssuesUrl();
	return (
		<>
			<PageHeader eyebrow="Accessibility" title="Accessibility statement" />
			<div className="mx-auto w-full max-w-6xl px-5 pb-16">
				<div className="grid max-w-2xl gap-4">
					<p className="text-lg">
						Nama-Stay aims to be usable by everyone: with a keyboard, a screen reader, a phone or a large text size.
					</p>

					<h2 className="mt-6 text-2xl">The standard</h2>
					<p>We aim to meet the Web Content Accessibility Guidelines (WCAG) 2.2 at level AA.</p>

					<h2 className="mt-6 text-2xl">How it is tested</h2>
					<ul className="grid list-disc gap-1.5 pl-5">
						<li>
							Automated axe checks on every public page, at a desktop width and a 375-pixel phone width, signed out and signed
							in as each role. They run before every change is merged, and any problem they find stops the change.
						</li>
						<li>
							A manual keyboard pass: every link and control can be reached and used with the keyboard, and focus is always
							visible.
						</li>
					</ul>

					<h2 className="mt-6 text-2xl">Known limitations</h2>
					<p>None are known at the moment. If you find one, please tell us.</p>

					<h2 className="mt-6 text-2xl">Report a problem</h2>
					{issues ? (
						<p>
							Open an issue on the{" "}
							<a href={issues} rel="noopener">
								source code repository
							</a>
							.
						</p>
					) : (
						<p>
							Use the contact details on{" "}
							<a href="https://kitmakesthings.com" rel="noopener">
								kitmakesthings.com
							</a>
							.
						</p>
					)}
				</div>
			</div>
		</>
	);
}
