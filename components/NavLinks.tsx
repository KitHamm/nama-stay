"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { currentNavHref, type NavLink } from "@/lib/site/navigation";

type NavLinksProps = { links: readonly NavLink[]; label: string; variant: "bar" | "drawer" };

// Every bar link keeps the same pill shape, including the current one. Its underline is an after: bar drawn inside the
// pill: a border on a rounded-full link would curve into a crescent at the ends.
const BAR_LINK =
	"relative inline-flex min-h-11 items-center rounded-full border-b-2 border-transparent px-3 text-sm font-medium text-ink no-underline transition-colors hover:bg-brand-soft hover:text-ink";
const BAR_CURRENT = "font-bold after:absolute after:inset-x-4 after:bottom-1 after:h-0.5 after:bg-accent";
const DRAWER_LINK = "flex min-h-12 items-center rounded-md px-4 font-medium text-ink no-underline hover:bg-brand-soft hover:text-ink";

/** The site's links for one role, in the header bar or in the drawer. The current page is marked for assistive tech. */
export function NavLinks({ links, label, variant }: NavLinksProps) {
	const pathname = usePathname();
	// Only the longest matching link is current, so /admin/classes doesn't also mark Timetable.
	const currentHref = currentNavHref(pathname, links);
	return (
		<nav aria-label={label} className={variant === "bar" ? "hidden items-center gap-1 lg:flex" : "grid p-3"}>
			{links.map((link) => {
				const current = link.href === currentHref;
				const className =
					variant === "bar"
						? `${BAR_LINK} ${current ? BAR_CURRENT : ""}`
						: `${DRAWER_LINK} ${current ? "bg-brand-soft font-bold" : ""}`;
				return (
					<Link key={link.href} href={link.href} aria-current={current ? "page" : undefined} className={className}>
						{link.label}
					</Link>
				);
			})}
		</nav>
	);
}
