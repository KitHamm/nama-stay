import type { Metadata } from "next";
import "./globals.css";
import { fontVariables } from "@/app/fonts";
import { SiteHeader } from "@/components/SiteHeader";

export const metadata: Metadata = {
	title: { default: "Nama-Stay", template: "%s · Nama-Stay" },
	description: "Sit. Stay. Stretch. A demo booking studio for dog yoga.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
	return (
		<html lang="en-GB" className={`${fontVariables} h-full`}>
			{/* Reading the session here makes every page render per request; accepted until public-pages revisits the header. */}
			<body className="flex min-h-full flex-col">
				<SiteHeader />
				{children}
			</body>
		</html>
	);
}
