import type { Metadata } from "next";
import { MessageList } from "@/app/inbox/_components/MessageList";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { EmptyState } from "@/components/ui/EmptyState";
import { MailIcon } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/PageHeader";
import { requireUserPage } from "@/lib/dal";
import { listInboxEmails } from "@/lib/dal/inbox";
import { INBOX_PATH } from "@/lib/email/message";
import { TIMETABLE_PATH } from "@/lib/studio/timetable";

export const metadata: Metadata = { title: "Demo inbox" };

export default async function InboxPage() {
	const session = await requireUserPage(INBOX_PATH);
	const isOwner = session.user.role === "OWNER";
	const emails = await listInboxEmails();
	return (
		<>
			<PageHeader eyebrow="Demo inbox" title="Inbox" />
			<div className="mx-auto grid w-full max-w-inbox gap-6 px-5 pb-16">
				{isOwner ? (
					<AlertBanner tone="info" title="Nothing here was really emailed." live={false}>
						<p>This inbox shows the messages the real system would have sent.</p>
					</AlertBanner>
				) : null}
				{emails.length === 0 ? (
					<EmptyState
						icon={<MailIcon className="size-14 text-brand" />}
						title="No messages yet"
						action={
							<ButtonLink href={TIMETABLE_PATH} variant="secondary">
								View timetable
							</ButtonLink>
						}
					>
						{isOwner ? "Booking confirmations, cancellations and contact form messages will appear here." : null}
					</EmptyState>
				) : (
					<MessageList emails={emails} />
				)}
			</div>
		</>
	);
}
