"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { isCurrentPath, type NavLink } from "@/lib/site/navigation";

type NavLinksProps = { links: readonly NavLink[]; label: string; variant: "bar" | "drawer" };

const BAR_LINK =
	"inline-flex min-h-11 items-center rounded-full border-b-2 px-3 text-sm font-medium text-ink no-underline transition-colors hover:bg-brand-soft hover:text-ink";
const DRAWER_LINK = "flex min-h-12 items-center rounded-md px-4 font-medium text-ink no-underline hover:bg-brand-soft hover:text-ink";

/** The site's links for one role, in the header bar or in the drawer. The current page is marked for assistive tech. */
export function NavLinks({ links, label, variant }: NavLinksProps) {
	const pathname = usePathname();
	return (
		<nav aria-label={label} className={variant === "bar" ? "hidden items-center gap-1 lg:flex" : "grid p-3"}>
			{links.map((link) => {
				const current = isCurrentPath(pathname, link.href);
				const className =
					variant === "bar"
						? `${BAR_LINK} ${current ? "border-accent font-bold" : "border-transparent"}`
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
