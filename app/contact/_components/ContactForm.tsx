"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { sendContactMessage } from "@/app/actions/contact";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Button } from "@/components/ui/Button";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { ErrorSummary } from "@/components/ui/ErrorSummary";
import { Field } from "@/components/ui/Field";
import { TextArea } from "@/components/ui/TextArea";
import { signInReturnPath } from "@/lib/auth/landing";
import {
	CONTACT_PATH,
	HONEYPOT_FIELD,
	type ContactFormResponse,
	type ContactFormValues,
	type ContactSentPayload,
} from "@/lib/contact/contact-form";
import { INBOX_PATH } from "@/lib/email/message";

type ContactFormProps = { initialEmail: string };

type ContactFormRoundProps = {
	initial: ContactFormValues;
	/** True after "Send another message": the message field takes focus, since the name and address are kept. */
	focusMessage: boolean;
	onSendAnother: (sent: ContactSentPayload) => void;
};

/** The contact form for a signed-in visitor. Errors keep the values typed, and every result moves focus to its message. */
export function ContactForm({ initialEmail }: ContactFormProps) {
	// "Send another message" remounts the round with a new key: a fresh action state, the name and address just sent,
	// and an empty message.
	const [round, setRound] = useState({
		key: 0,
		initial: { name: "", email: initialEmail, message: "" } satisfies ContactFormValues,
		focusMessage: false,
	});
	return (
		<ContactFormRound
			key={round.key}
			initial={round.initial}
			focusMessage={round.focusMessage}
			onSendAnother={(sent) =>
				setRound((current) => ({
					key: current.key + 1,
					initial: { name: sent.name, email: sent.email, message: "" },
					focusMessage: true,
				}))
			}
		/>
	);
}

function ContactFormRound({ initial, focusMessage, onSendAnother }: ContactFormRoundProps) {
	const [state, formAction, pending] = useActionState<ContactFormResponse | undefined, FormData>(sendContactMessage, undefined);
	// Controlled, so the values survive React resetting the form after the action, whatever the result.
	const [values, setValues] = useState<ContactFormValues>(initial);
	const focusRef = useRef<HTMLDivElement>(null);
	const messageRef = useRef<HTMLTextAreaElement>(null);
	const fields = state && !state.ok ? state.fields : undefined;
	const fieldErrors = [
		fields?.name ? { fieldId: "contact-name", message: fields.name } : null,
		fields?.email ? { fieldId: "contact-email", message: fields.email } : null,
		fields?.message ? { fieldId: "contact-message", message: fields.message } : null,
	].filter((entry) => entry !== null);
	const failure = state && !state.ok && fieldErrors.length === 0 ? state : null;
	// Every result moves focus: the success alert, the error summary or the error alert.
	useEffect(() => {
		if (state) focusRef.current?.focus();
	}, [state]);
	useEffect(() => {
		if (focusMessage) messageRef.current?.focus();
	}, [focusMessage]);

	function update<K extends keyof ContactFormValues>(key: K, value: ContactFormValues[K]) {
		setValues((current) => ({ ...current, [key]: value }));
	}

	if (state?.ok) {
		return (
			<>
				<AlertBanner ref={focusRef} focusable id="contact-sent" tone="success" title="Message sent.">
					<p>
						{`Thank you, ${state.payload.name}. We will reply to ${state.payload.email}. In this demo nothing is emailed: your message and our automatic reply are in the demo inbox.`}
					</p>
				</AlertBanner>
				<div className="mt-8 flex flex-wrap gap-3">
					<ButtonLink href="/" variant="secondary">
						Back to the studio
					</ButtonLink>
					<ButtonLink href={INBOX_PATH} variant="quiet">
						Open demo inbox
					</ButtonLink>
					<Button type="button" variant="quiet" onClick={() => onSendAnother(state.payload)}>
						Send another message
					</Button>
				</div>
			</>
		);
	}

	return (
		<>
			{fieldErrors.length > 0 ? (
				<div className="mb-6">
					<ErrorSummary ref={focusRef} errors={fieldErrors} />
				</div>
			) : failure ? (
				<AlertBanner ref={focusRef} focusable id="contact-form-error" tone="error" title={failure.message} className="mb-6">
					{failure.code === "EXPIRED" ? (
						<p>
							<Link href={signInReturnPath(CONTACT_PATH)}>Create a new demo account</Link>
						</p>
					) : null}
					{failure.code === "NOT_AUTHORIZED" ? (
						<p>
							<Link href={signInReturnPath(CONTACT_PATH)}>Sign in</Link>
						</p>
					) : null}
				</AlertBanner>
			) : null}
			<form action={formAction} noValidate className="grid gap-5">
				<div aria-hidden="true" className="sr-only">
					<label htmlFor="contact-company-website">Leave this field empty</label>
					<input id="contact-company-website" name={HONEYPOT_FIELD} type="text" tabIndex={-1} autoComplete="off" />
				</div>
				<Field
					id="contact-name"
					name="name"
					label="Your name"
					autoComplete="name"
					required
					value={values.name}
					onChange={(event) => update("name", event.target.value)}
					error={fields?.name}
				/>
				<Field
					id="contact-email"
					name="email"
					type="email"
					label="Email address"
					hint="We reply to this address. In this demo, replies appear in the demo inbox. Please do not enter real details."
					autoComplete="email"
					spellCheck={false}
					required
					value={values.email}
					onChange={(event) => update("email", event.target.value)}
					error={fields?.email}
				/>
				{/* No maxLength: the server's error explains the limit instead of the browser silently cutting text. */}
				<TextArea
					id="contact-message"
					ref={messageRef}
					name="message"
					label="Message"
					hint="At least 10 characters."
					required
					value={values.message}
					onChange={(event) => update("message", event.target.value)}
					error={fields?.message}
				/>
				<div className="mt-3 flex flex-wrap gap-3">
					<Button type="submit" pending={pending}>
						{pending ? "Sending" : "Send message"}
					</Button>
				</div>
			</form>
		</>
	);
}
