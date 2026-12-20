import { LiveStatusRegion } from "@/components/LiveStatus";
import { requireOwnerPage } from "@/lib/dal";

// Belt and braces: the page checks too, so the layout can't be the only gate. The live region announces the flash
// ("Booking confirmed.") and stays mounted while an action redirects from a form to My bookings.
export default async function AccountLayout({ children }: LayoutProps<"/account">) {
	await requireOwnerPage("/account");
	return <LiveStatusRegion>{children}</LiveStatusRegion>;
}
