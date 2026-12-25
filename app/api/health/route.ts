import { connection } from "next/server";
import { createLogger } from "@kithamm/logger";
import { prisma } from "@/lib/prisma";
import { toError } from "@/lib/to-error";

const log = createLogger("health");

export async function GET() {
	await connection(); // answer each request, never from the build
	try {
		await prisma.$queryRaw`SELECT 1`;
		return Response.json({ ok: true });
	} catch (error) {
		// A warning, not an error: this is asked every few minutes, and each error sends Kit an email.
		log.warn("Health check failed", undefined, toError(error));
		return Response.json({ ok: false }, { status: 503 });
	}
}
