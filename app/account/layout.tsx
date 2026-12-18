import { requireOwnerPage } from "@/lib/dal";

// Belt and braces: the page checks too, so the layout can't be the only gate.
export default async function AccountLayout({ children }: LayoutProps<"/account">) {
	await requireOwnerPage("/account");
	return children;
}
