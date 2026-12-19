import type { Metadata } from "next";
import { StatusScreen } from "@/components/StatusScreen";
import { ButtonLink } from "@/components/ui/ButtonLink";

export const metadata: Metadata = { title: "Page not found" };

/** An unknown address. It renders inside the root layout, so the banner, header and footer are there too. */
export default function NotFound() {
	return (
		<StatusScreen
			code="404"
			title="This page is not on the mat."
			lead="The address may be wrong, or the page may have moved. Nothing is broken on your side."
		>
			<ButtonLink href="/">Go to the home page</ButtonLink>
			<ButtonLink href="/timetable" variant="secondary">
				View timetable
			</ButtonLink>
		</StatusScreen>
	);
}
