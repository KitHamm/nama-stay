import type { Metadata } from "next";
import "./globals.css";
import { fontVariables } from "@/app/fonts";
import { DemoBanner } from "@/components/DemoBanner";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

export const metadata: Metadata = {
	title: { default: "Nama-Stay", template: "%s · Nama-Stay" },
	description: "Sit. Stay. Stretch. A demo booking studio for dog yoga.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
	return (
		<html lang="en-GB" className={`${fontVariables} h-full`}>
			<body className="flex min-h-full flex-col">
				<a
					href="#main"
					className="sr-only rounded-sm bg-ink px-4 py-3 font-semibold text-surface hover:text-surface focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-50"
				>
					Skip to main content
				</a>
				<DemoBanner />
				{/* The header reads the session, so every page renders per request. Signed out, nothing reads the database. */}
				<SiteHeader />
				<main id="main" tabIndex={-1} className="flex-1">
					{children}
				</main>
				<SiteFooter />
			</body>
		</html>
	);
}
