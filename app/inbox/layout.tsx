import { requireUserPage } from "@/lib/dal";
import { INBOX_PATH } from "@/lib/email/message";

// Belt and braces: every page checks too, so the layout can't be the only gate. Either role may open the inbox.
export default async function InboxLayout({ children }: LayoutProps<"/inbox">) {
	await requireUserPage(INBOX_PATH);
	return children;
}
