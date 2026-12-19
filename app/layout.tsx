import type { Metadata } from "next";
import "./globals.css";
import { fontVariables } from "@/app/fonts";
import { DemoBanner } from "@/components/DemoBanner";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { siteUrl } from "@/lib/site/site-url";

export const metadata: Metadata = {
	metadataBase: siteUrl(),
	title: { default: "Nama-Stay · Sit. Stay. Stretch.", template: "%s · Nama-Stay" },
	description: "Sit. Stay. Stretch. A fictional yoga studio for dogs, built as a portfolio demo.",
	// A fictional demo must never be indexed. The X-Robots-Tag header (next.config.ts) covers non-HTML responses too.
	robots: { index: false, follow: false },
	openGraph: { type: "website", siteName: "Nama-Stay", locale: "en_GB" },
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
