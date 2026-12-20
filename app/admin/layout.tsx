import { LiveStatusRegion } from "@/components/LiveStatus";
import { ADMIN_PATH } from "@/lib/admin/paths";
import { requireAdminPage } from "@/lib/dal";

// Belt and braces: the page checks too, so the layout can't be the only gate. The live region announces the admin's flash
// notices (a dialog form saved, a class type removed) and stays mounted while those actions run.
export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
	await requireAdminPage(ADMIN_PATH);
	return <LiveStatusRegion>{children}</LiveStatusRegion>;
}
