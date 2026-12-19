import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import type { InboxListItem } from "@/lib/dal/inbox";
import { sentLabel } from "@/lib/email/inbox-copy";

export function MessageList({ emails }: { emails: InboxListItem[] }) {
	return (
		<ul aria-label="Messages" className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface-raised">
			{emails.map((email) => (
				<li key={email.id}>
					<Link
						href={`/inbox/${email.id}`}
						className="block min-h-18 px-5 py-4 text-ink no-underline hover:bg-brand-soft hover:text-ink focus-visible:-outline-offset-3"
					>
						<span className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
							<span className="flex min-w-0 flex-wrap items-center gap-2">
								<span className="line-clamp-2 min-w-0 font-semibold">{email.subject}</span>
								{email.unread ? <Badge tone="info">New</Badge> : null}
							</span>
							<time dateTime={email.sentAt.toISOString()} className="shrink-0 text-sm text-ink-muted">
								{sentLabel(email.sentAt)}
							</time>
						</span>
						<span className="mt-1 block truncate text-sm text-ink-muted">{email.preview}</span>
					</Link>
				</li>
			))}
		</ul>
	);
}
