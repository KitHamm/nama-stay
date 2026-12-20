import { Cormorant_Garamond, Figtree } from "next/font/google";

// Shared by the root layout and global-error, which renders its own <html> and so needs the fonts again.
export const figtree = Figtree({ variable: "--font-figtree", subsets: ["latin"] });
export const cormorant = Cormorant_Garamond({
	variable: "--font-cormorant",
	subsets: ["latin"],
	weight: ["300", "400", "500", "600"],
	style: ["normal", "italic"],
});
export const fontVariables = `${figtree.variable} ${cormorant.variable}`;
