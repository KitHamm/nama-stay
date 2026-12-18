import { requireAdminPage } from "@/lib/dal";

// Belt and braces: the page checks too, so the layout can't be the only gate.
export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
	await requireAdminPage("/admin");
	return children;
}
