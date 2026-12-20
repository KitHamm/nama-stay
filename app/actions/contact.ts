"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { err, errForm, okPayload } from "@kithamm/action-response";
import { createLogger } from "@kithamm/logger";
import { getClientIp, hashIp } from "@/lib/auth/client-ip";
import { claimContactSend } from "@/lib/auth/login-throttle";
import { contactAutoReplyEmail, contactStudioEmail } from "@/lib/contact/contact-emails";
import {
	CONTACT_FORM_INVALID_MESSAGE,
	CONTACT_RATE_LIMITED_MESSAGE,
	CONTACT_SEND_FAILED_MESSAGE,
	contactFormSchema,
	isHoneypotFilled,
	readContactFormData,
	type ContactFormResponse,
} from "@/lib/contact/contact-form";
import { isDalError, requireUser } from "@/lib/dal";
import { mailer } from "@/lib/email/mailer";
import { INBOX_PATH, STUDIO_ADDRESS } from "@/lib/email/message";
import { toError } from "@/lib/to-error";

const log = createLogger("contactActions");

// Never log the name, email or message a visitor types (they may be real despite the warnings): ids only.

/**
 * The contact form. In the description's order: signed in (either role), valid fields, the rate limit, the honeypot,
 * then the studio copy and the auto-reply. Only a valid request counts toward the limit; a honeypot hit and a failed
 * send do count, because the row is recorded before either.
 */
export async function sendContactMessage(_prev: ContactFormResponse | undefined, formData: FormData): Promise<ContactFormResponse> {
	const session = await requireUser();
	if (isDalError(session)) return session;
	const { demoSessionId, id: userId } = session.user;

	const parsed = contactFormSchema.safeParse(readContactFormData(formData));
	if (!parsed.success) {
		log.warn("Rejected contact message, invalid fields", { userId });
		return errForm(CONTACT_FORM_INVALID_MESSAGE, parsed.error, "VALIDATION");
	}
	const { name, email, message } = parsed.data;
	const sent = okPayload("Message sent", { name, email });

	let allowed: boolean;
	try {
		allowed = await claimContactSend(demoSessionId, hashIp(getClientIp(await headers())));
	} catch (error) {
		log.error("Failed to check the contact rate limit", { userId, demoSessionId }, toError(error));
		return err(CONTACT_SEND_FAILED_MESSAGE, "SERVER");
	}
	if (!allowed) {
		log.warn("Refused contact message, rate limited", { userId, demoSessionId });
		return err(CONTACT_RATE_LIMITED_MESSAGE, "FORBIDDEN");
	}

	// A bot sees the normal success, so it has no signal to adapt to. Nothing is sent.
	if (isHoneypotFilled(formData)) {
		log.warn("Dropped contact message, honeypot filled", { userId, demoSessionId });
		return sent;
	}

	const visitor = { name, address: email };
	// The studio copy is the send: if it fails, nothing was sent and the visitor is told.
	try {
		await mailer.send({ from: visitor, to: STUDIO_ADDRESS, ...contactStudioEmail(message) }, { demoSessionId });
	} catch (error) {
		log.error("Failed to send a contact message", { userId, demoSessionId }, toError(error));
		return err(CONTACT_SEND_FAILED_MESSAGE, "SERVER");
	}
	// Best effort, as the booking emails: two separate sends, as a real provider needs, so the studio copy stands alone.
	try {
		await mailer.send({ from: STUDIO_ADDRESS, to: visitor, ...contactAutoReplyEmail(name, message) }, { demoSessionId });
	} catch (error) {
		log.error("Failed to send the contact auto-reply", { userId, demoSessionId }, toError(error));
	}

	log.info("Sent a contact message", { userId, demoSessionId });
	revalidatePath(INBOX_PATH);
	return sent;
}
