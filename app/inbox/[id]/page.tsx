import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EmailMessage } from "@/app/inbox/_components/EmailMessage";
import { MarkRead } from "@/app/inbox/_components/MarkRead";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { BackIcon } from "@/components/ui/icons";
import { requireUserPage } from "@/lib/dal";
import { findInboxEmail } from "@/lib/dal/inbox";
import { INBOX_PATH } from "@/lib/email/message";

export async function generateMetadata({ params }: PageProps<"/inbox/[id]">): Promise<Metadata> {
	const { id } = await params;
	await requireUserPage(`${INBOX_PATH}/${id}`);
	const email = await findInboxEmail(id);
	// The subject is the page's title, so the route announcer reads it on navigation.
	return { title: email ? email.subject : "Demo inbox" };
}

export default async function InboxMessagePage({ params }: PageProps<"/inbox/[id]">) {
	const { id } = await params;
	await requireUserPage(`${INBOX_PATH}/${id}`);
	// Another demo's message, a made-up id and one trimmed by the cap all look the same: a 404.
	const email = await findInboxEmail(id);
	if (!email) notFound();
	return (
		<div className="mx-auto w-full max-w-narrow px-5 pt-10 pb-16">
			<nav aria-label="Breadcrumb" className="mb-4 text-sm">
				<Link href={INBOX_PATH} className="inline-flex min-h-11 items-center gap-1.5">
					<BackIcon className="size-4" />
					Back to inbox
				</Link>
			</nav>
			<div className="grid gap-5">
				<AlertBanner tone="info" title="Demo only. This was not sent." live={false} />
				<EmailMessage email={email} />
			</div>
			{email.unread ? <MarkRead emailId={email.id} /> : null}
		</div>
	);
}
