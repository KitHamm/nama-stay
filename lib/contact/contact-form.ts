import { z } from "zod";
import type { ActionFormPayloadResponse } from "@kithamm/action-response";

export const CONTACT_PATH = "/contact";

export const CONTACT_NAME_MAX = 100;
export const CONTACT_EMAIL_MAX = 254;
export const CONTACT_MESSAGE_MIN = 10;
export const CONTACT_MESSAGE_MAX = 2000;
/** The hidden field only a bot fills. Its name is the design's. */
export const HONEYPOT_FIELD = "company_website";

const NAME_REQUIRED = "Enter your name.";
const NAME_TOO_LONG = `Keep your name under ${CONTACT_NAME_MAX} characters.`;
const NAME_HAS_CONTROL = "Your name can't contain line breaks or hidden characters.";
const EMAIL_INVALID = "Enter an email address in the form name@example.com.";
const MESSAGE_TOO_SHORT = `Write a message of at least ${CONTACT_MESSAGE_MIN} characters.`;
const MESSAGE_TOO_LONG = `Keep your message under ${CONTACT_MESSAGE_MAX} characters.`;

export const CONTACT_FORM_INVALID_MESSAGE = "Fix the problems with this form.";
export const CONTACT_RATE_LIMITED_MESSAGE = "You have sent several messages in a short time. Try again in 15 minutes.";
export const CONTACT_SEND_FAILED_MESSAGE = "We could not send your message. Nothing was sent. Try again.";

// Every field is trimmed, so whitespace only counts as empty. Each field's checks abort at the first failure, so the
// form shows one error per field (errForm keeps one message per field). The message's line breaks are normalised to
// \n before it is measured, because browsers submit a textarea's line breaks as \r\n.
export const contactFormSchema = z.object({
	name: z
		.string({ error: NAME_REQUIRED })
		.trim()
		.min(1, { error: NAME_REQUIRED, abort: true })
		.max(CONTACT_NAME_MAX, { error: NAME_TOO_LONG })
		// A line break in the name would break the studio copy's From header, so control characters are refused.
		.regex(/^[^\p{Cc}]*$/u, { error: NAME_HAS_CONTROL }),
	email: z
		.string({ error: EMAIL_INVALID })
		.trim()
		.min(1, { error: EMAIL_INVALID, abort: true })
		.max(CONTACT_EMAIL_MAX, { error: EMAIL_INVALID, abort: true })
		.email({ error: EMAIL_INVALID }),
	message: z
		.string({ error: MESSAGE_TOO_SHORT })
		.overwrite((text) => text.replace(/\r\n?/g, "\n"))
		.trim()
		.min(CONTACT_MESSAGE_MIN, { error: MESSAGE_TOO_SHORT, abort: true })
		.max(CONTACT_MESSAGE_MAX, { error: MESSAGE_TOO_LONG }),
});

export type ContactFormValues = { name: string; email: string; message: string };

/** What the success alert needs: the name and address as sent (trimmed). */
export type ContactSentPayload = { name: string; email: string };

export type ContactFormResponse = ActionFormPayloadResponse<typeof contactFormSchema.shape, ContactSentPayload>;

export function readContactFormData(formData: FormData) {
	return { name: formData.get("name"), email: formData.get("email"), message: formData.get("message") };
}

/** True when the hidden field holds anything but whitespace: only a bot fills it. */
export function isHoneypotFilled(formData: FormData): boolean {
	const value = formData.get(HONEYPOT_FIELD);
	return typeof value === "string" && value.trim() !== "";
}
