import { formatLondonTime, londonDateOf } from "@/lib/dates/london-time";
import type { EmailAddress } from "@/lib/email/message";
import { dayMonthLabel } from "@/lib/studio/timetable";

/** "Demo dog owner <owner.ab12@nama-stay.demo>" */
export function formatAddress(address: EmailAddress): string {
	return `${address.name} <${address.address}>`;
}

/** The list's one-line preview: "To <name>. <first body line after the greeting>" (the only line when there is one). */
export function inboxPreview(toName: string, paragraphs: readonly string[]): string {
	const line = paragraphs[1] ?? paragraphs[0] ?? "";
	return `To ${toName}. ${line}`;
}

/** "19 Dec, 14:05", London time: the list's and the message's sent date. */
export function sentLabel(sentAt: Date): string {
	return `${dayMonthLabel(londonDateOf(sentAt))}, ${formatLondonTime(sentAt)}`;
}
