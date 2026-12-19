import "server-only";
import { createLogger } from "@kithamm/logger";
import { mailer } from "@/lib/email/mailer";
import { STUDIO_ADDRESS, type EmailContent } from "@/lib/email/message";
import { prisma } from "@/lib/prisma";
import { toError } from "@/lib/to-error";

// Ids only: never subjects, bodies, addresses or dog names.
const log = createLogger("ownerEmail");

/**
 * Sends `content` from the studio to the demo session's owner login, as its name and address stand. Best effort: call
 * it only after the action's own write has committed (a provider can't join a database transaction). It never throws:
 * a failure is logged and the caller carries on as if it had been sent. `context` is ids only.
 */
export async function sendOwnerEmail(
	scope: { demoSessionId: string; ownerUserId: string },
	content: EmailContent,
	context: Record<string, string>,
): Promise<void> {
	try {
		const owner = await prisma.user.findFirst({
			where: { id: scope.ownerUserId, demoSessionId: scope.demoSessionId },
			select: { name: true, email: true },
		});
		if (!owner) {
			log.warn("Skipped an email, owner login not found", { userId: scope.ownerUserId, ...context });
			return;
		}
		await mailer.send(
			{ from: STUDIO_ADDRESS, to: { name: owner.name, address: owner.email }, ...content },
			{ demoSessionId: scope.demoSessionId },
		);
		log.info("Sent an email", { userId: scope.ownerUserId, ...context });
	} catch (error) {
		log.error("Failed to send an email", { userId: scope.ownerUserId, ...context }, toError(error));
	}
}
