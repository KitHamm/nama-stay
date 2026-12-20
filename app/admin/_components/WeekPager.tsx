import { ButtonLink } from "@/components/ui/ButtonLink";
import { ArrowIcon, BackIcon } from "@/components/ui/icons";
import type { AdminWeek } from "@/lib/admin/week";

/** Previous and Next week links, shown only where the week has a neighbour inside the range. */
export function WeekPager({ week }: { week: AdminWeek }) {
	return (
		<nav aria-label="Weeks" className="mb-6 flex flex-wrap items-center justify-between gap-3">
			{week.previousHref ? (
				<ButtonLink href={week.previousHref} variant="secondary" size="sm">
					<BackIcon className="size-4" />
					Previous week
				</ButtonLink>
			) : (
				<span />
			)}
			<p className="font-semibold">{week.label}</p>
			{week.nextHref ? (
				<ButtonLink href={week.nextHref} variant="secondary" size="sm">
					Next week
					<ArrowIcon className="size-4" />
				</ButtonLink>
			) : (
				<span />
			)}
		</nav>
	);
}
