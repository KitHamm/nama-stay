import type { Metadata } from "next";
import { Cormorant_Garamond, Figtree } from "next/font/google";
import "./globals.css";
import { SiteHeader } from "@/components/SiteHeader";

const figtree = Figtree({ variable: "--font-figtree", subsets: ["latin"] });
const cormorant = Cormorant_Garamond({ variable: "--font-cormorant", subsets: ["latin"], weight: ["400", "500", "600"] });

export const metadata: Metadata = {
	title: { default: "Nama-Stay", template: "%s · Nama-Stay" },
	description: "Sit. Stay. Stretch. A demo booking studio for dog yoga.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
	return (
		<html lang="en-GB" className={`${figtree.variable} ${cormorant.variable} h-full`}>
			{/* Reading the session here makes every page render per request; accepted until public-pages revisits the header. */}
			<body className="flex min-h-full flex-col">
				<SiteHeader />
				{children}
			</body>
		</html>
	);
}
