import type { InboxEmail } from "@/lib/dal/inbox";
import { sentLabel } from "@/lib/email/inbox-copy";

export function EmailMessage({ email }: { email: InboxEmail }) {
	return (
		<article
			aria-labelledby="message-subject"
			className="overflow-hidden rounded-md border border-border bg-surface-raised shadow-soft"
		>
			<div className="grid gap-2 border-b border-border bg-surface-sunken px-6 py-5">
				<h1 id="message-subject" tabIndex={-1} className="font-sans text-lg font-semibold break-words">
					{email.subject}
				</h1>
				<dl className="grid gap-1 text-sm">
					<div className="flex flex-wrap gap-x-2">
						<dt className="text-ink-muted">From</dt>
						<dd className="min-w-0 break-words">{email.from}</dd>
					</div>
					<div className="flex flex-wrap gap-x-2">
						<dt className="text-ink-muted">To</dt>
						<dd className="min-w-0 break-words">{email.to}</dd>
					</div>
					<div className="flex flex-wrap gap-x-2">
						<dt className="text-ink-muted">Date</dt>
						<dd>
							<time dateTime={email.sentAt.toISOString()}>{sentLabel(email.sentAt)}</time>
						</dd>
					</div>
				</dl>
			</div>
			<div className="grid max-w-xl gap-4 px-6 py-6 break-words">
				{email.paragraphs.map((paragraph, index) => (
					<p key={index}>{paragraph}</p>
				))}
				<p className="text-ink-muted">{email.signOff}</p>
			</div>
		</article>
	);
}
