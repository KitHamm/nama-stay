"use client";

import "./globals.css";
import { fontVariables } from "@/app/fonts";
import { DemoBanner } from "@/components/DemoBanner";
import { StatusScreen } from "@/components/StatusScreen";
import { Button } from "@/components/ui/Button";
import { ButtonLink } from "@/components/ui/ButtonLink";

// Replaces the root layout when the layout itself fails, so it brings its own document, styles and fonts. It shows no
// details of the error; instrumentation.ts logs them on the server.
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
	return (
		<html lang="en-GB" className={`${fontVariables} h-full`}>
			<body className="flex min-h-full flex-col">
				<title>Something went wrong · Nama-Stay</title>
				<DemoBanner />
				<main id="main" className="flex-1">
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
				</main>
			</body>
		</html>
	);
}
