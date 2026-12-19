import { STUDIO_SIGN_OFF, type EmailContent } from "@/lib/email/message";

const SUBJECT_PREVIEW_LENGTH = 48;

/** The message as body paragraphs: one per line, blank lines dropped, each trimmed. */
export function messageParagraphs(message: string): string[] {
	return message
		.split(/\r\n|\r|\n/)
		.map((line) => line.trim())
		.filter((line) => line !== "");
}

/**
 * "Contact form: <first 48 characters>", with "…" when the message is longer. Line breaks and runs of spaces become one
 * space, so the subject stays one line. Counted in characters, not UTF-16 units, so an emoji is never cut in half.
 */
export function contactSubject(message: string): string {
	const characters = Array.from(message.replace(/\s+/g, " ").trim());
	const preview = characters.slice(0, SUBJECT_PREVIEW_LENGTH).join("");
	return `Contact form: ${preview}${characters.length > SUBJECT_PREVIEW_LENGTH ? "…" : ""}`;
}

/** The studio copy: what the studio receives. Addressed by the caller. */
export function contactStudioEmail(message: string): EmailContent {
	return {
		subject: contactSubject(message),
		paragraphs: ["New message from the contact form.", ...messageParagraphs(message)],
		signOff: "Sent by the Nama-Stay contact form",
	};
}

/** The automatic reply to the visitor. Addressed by the caller. */
export function contactAutoReplyEmail(name: string, message: string): EmailContent {
	return {
		subject: "We got your message",
		paragraphs: [
			`Hello ${name},`,
			"Thank you for writing to Nama-Stay. This is an automatic reply to say your message arrived.",
			"A real studio would answer within two working days. This one is fictional, so no one will.",
			"Your message:",
			...messageParagraphs(message),
		],
		signOff: STUDIO_SIGN_OFF,
	};
}
