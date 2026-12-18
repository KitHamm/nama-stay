import type { Metadata } from "next";
import { SignedInLead } from "@/components/SignedInLead";
import { PageHeader } from "@/components/ui/PageHeader";
import { requireOwnerPage } from "@/lib/dal";

export const metadata: Metadata = { title: "Your account" };

export default async function AccountPage() {
	const session = await requireOwnerPage("/account");
	return (
		<main className="flex-1">
			<PageHeader
				eyebrow="Dog owner"
				title="Your account"
				lead={<SignedInLead name={session.user.name} email={session.user.email} />}
			/>
			<div className="mx-auto w-full max-w-6xl px-5 pb-16">
				<p className="max-w-2xl text-ink-muted">This demo account and everything in it is deleted 24 hours after it was created.</p>
			</div>
		</main>
	);
}
