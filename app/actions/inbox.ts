"use server";

import { revalidatePath } from "next/cache";
import { err, ok, type ActionResponse } from "@kithamm/action-response";
import { createLogger } from "@kithamm/logger";
import { isRecordId } from "@/lib/bookings/booking-rules";
import { isDalError, requireUser } from "@/lib/dal";
import { INBOX_PATH } from "@/lib/email/message";
import { prisma } from "@/lib/prisma";
import { toError } from "@/lib/to-error";

const log = createLogger("inboxActions");

/**
 * Marks one of the demo's messages read. Called from the message page's effect after it loads, never during render,
 * so a prefetch can't mark mail read. Already read, made up or another demo's: a no-op with the same answer, so ids
 * can't be probed. The client ignores the result: a failure leaves the message New until it is opened again.
 */
export async function markEmailRead(emailId: string): Promise<ActionResponse> {
	const session = await requireUser();
	if (isDalError(session)) return session;
	const { demoSessionId, id: userId } = session.user;
	if (!isRecordId(emailId)) {
		log.warn("Refused mark read, not an email id", { userId });
		return ok("Nothing to mark");
	}
	let count: number;
	try {
		// The demo scope and "still unread" are in the write itself.
		({ count } = await prisma.demoEmail.updateMany({
			where: { id: emailId, demoSessionId, readAt: null },
			data: { readAt: new Date() },
		}));
	} catch (error) {
		log.error("Failed to mark an email read", { userId, emailId }, toError(error));
		return err("Something went wrong. Try again.", "SERVER");
	}
	if (count === 0) {
		log.info("Mark read was a no-op", { userId, emailId });
		return ok("Nothing to mark");
	}
	log.info("Marked an email read", { userId, emailId });
	revalidatePath(INBOX_PATH);
	return ok("Marked read");
}
