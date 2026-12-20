import "server-only";
import type { Mailer } from "@/lib/email/message";
import { DEMO_INBOX_CAP } from "@/lib/email/message";
import { prisma } from "@/lib/prisma";

// The demo's mailer: nothing leaves the server. The message is saved to the demo session's inbox instead.
export const demoInboxMailer: Mailer = {
	async send(message, { demoSessionId }) {
		await prisma.$transaction(async (tx) => {
			// One send per demo session at a time, so two at once can't both keep 101. NO KEY UPDATE rather than UPDATE:
			// inserts elsewhere that reference this demo session take KEY SHARE for their foreign key, which it doesn't block.
			await tx.$queryRaw`SELECT 1 FROM "DemoSession" WHERE id = ${demoSessionId} FOR NO KEY UPDATE`;
			await tx.demoEmail.create({
				data: {
					demoSessionId,
					fromName: message.from.name,
					fromAddress: message.from.address,
					toName: message.to.name,
					toAddress: message.to.address,
					subject: message.subject,
					paragraphs: message.paragraphs,
					signOff: message.signOff,
				},
				select: { id: true },
			});
			const overflow = await tx.demoEmail.findMany({
				where: { demoSessionId },
				orderBy: [{ sentAt: "desc" }, { id: "desc" }],
				skip: DEMO_INBOX_CAP,
				select: { id: true },
			});
			if (overflow.length > 0) await tx.demoEmail.deleteMany({ where: { id: { in: overflow.map((row) => row.id) } } });
		});
	},
};
