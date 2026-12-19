import Link from "next/link";

/**
 * The site-wide demo notice, above the header on every page. It has no hooks and no server imports, so the global
 * error page can render it too.
 */
export function DemoBanner() {
	return (
		<div role="region" aria-label="Demo notice" className="bg-ink px-5 py-2 text-center text-sm text-surface">
			Nama-Stay is a fictional demo. There are no real classes, dogs or emails.{" "}
			{/* Every link on ink sets its own colour: the base a:hover colour (brand-hover) would vanish on the background. */}
			<Link href="/demo-notice" className="font-semibold text-surface hover:text-surface-raised">
				Read the demo notice
			</Link>
		</div>
	);
}
