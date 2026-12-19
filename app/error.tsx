"use client";

import { StatusScreen } from "@/components/StatusScreen";
import { Button } from "@/components/ui/Button";
import { ButtonLink } from "@/components/ui/ButtonLink";

// Next sends Server Component errors here without their message in production. Nothing about the error is shown or
// logged here: instrumentation.ts logs it on the server.
export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
	return (
		<StatusScreen
			code="500"
			title="Something went wrong on our side."
			lead="The page could not be loaded. Nothing you did caused this. Try again in a moment."
		>
			<Button onClick={() => retry()}>Try again</Button>
			<ButtonLink href="/" variant="secondary">
				Go to the home page
			</ButtonLink>
		</StatusScreen>
	);
}
