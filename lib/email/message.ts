// The mailer's message shape: what any provider receives. Plain text only, never HTML.
export type EmailAddress = { name: string; address: string };

/** The rendered parts of a message, before it is addressed. */
export type EmailContent = { subject: string; paragraphs: string[]; signOff: string };

export type OutgoingEmail = EmailContent & { from: EmailAddress; to: EmailAddress };

/**
 * Sends one message. `scope` is the demo session the send belongs to: the demo inbox stores the message there, and a
 * real provider (real-email-provider, v2) can ignore it. Throws when the message can't be sent.
 */
export type Mailer = { send(message: OutgoingEmail, scope: { demoSessionId: string }): Promise<void> };

/** The studio's address: the sender of every booking email, and the recipient of contact form messages (contact-form). */
// Both demo domains (.example here, .demo for the logins) are reserved and route nowhere.
export const STUDIO_ADDRESS: EmailAddress = { name: "Nama-Stay", address: "hello@nama-stay.example" };

export const STUDIO_SIGN_OFF = "Nama-Stay (a fictional studio)";

/** Messages kept per demo session. Each send deletes any beyond the newest this many. */
export const DEMO_INBOX_CAP = 100;

export const INBOX_PATH = "/inbox";
