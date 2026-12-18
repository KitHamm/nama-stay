import type { Metadata } from "next";
import { SignedInLead } from "@/components/SignedInLead";
import { PageHeader } from "@/components/ui/PageHeader";
import { requireAdminPage } from "@/lib/dal";

export const metadata: Metadata = { title: "Studio admin" };

export default async function AdminPage() {
	const session = await requireAdminPage("/admin");
	return (
		<main className="flex-1">
			<PageHeader eyebrow="Studio" title="Studio admin" lead={<SignedInLead name={session.user.name} email={session.user.email} />} />
			<div className="mx-auto w-full max-w-6xl px-5 pb-16">
				<p className="max-w-2xl text-ink-muted">This demo studio and everything in it is deleted 24 hours after it was created.</p>
			</div>
		</main>
	);
}
