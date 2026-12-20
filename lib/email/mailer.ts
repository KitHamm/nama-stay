import "server-only";
import { demoInboxMailer } from "@/lib/email/demo-inbox-mailer";
import type { Mailer } from "@/lib/email/message";

// The one place that picks the implementation. A real provider (real-email-provider, v2) is a new Mailer in its own
// file and this line. Kept as an object so tests can replace send.
export const mailer: Mailer = demoInboxMailer;
