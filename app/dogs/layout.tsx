import { LiveStatusRegion } from "@/components/LiveStatus";
import { requireOwnerPage } from "@/lib/dal";

// Belt and braces: every page checks too, so the layout can't be the only gate. The live region announces the flash
// ("Biscuit has been added.") and stays mounted while an action redirects from a form to the list.
export default async function DogsLayout({ children }: LayoutProps<"/dogs">) {
	await requireOwnerPage("/dogs");
	return <LiveStatusRegion>{children}</LiveStatusRegion>;
}
