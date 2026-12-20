import { createLogger } from "@kithamm/logger";
import { purgeExpiredDemos } from "@/lib/demo/purge-expired-demos";
import { checkMaintenanceAuth } from "@/lib/maintenance/maintenance-auth";
import { toError } from "@/lib/to-error";

const log = createLogger("maintenanceRoute");

// Called hourly by system cron on the droplet (deploy/demo-maintenance.md). Machine-to-machine, so it authenticates
// itself with a bearer secret and is left out of the proxy matcher (standards §6). nginx also refuses the path to
// anything but localhost.
export async function POST(request: Request): Promise<Response> {
	const auth = checkMaintenanceAuth(request.headers.get("authorization"), process.env.MAINTENANCE_SECRET);
	if (auth !== "ok") {
		// The reason is for the server log only; the caller gets a bare 401 either way.
		log.warn("Refused maintenance call", { reason: auth });
		return new Response(null, { status: 401 });
	}
	try {
		const { deleted, remaining } = await purgeExpiredDemos();
		return Response.json({ deleted, remaining });
	} catch (error) {
		log.error("Demo purge failed", {}, toError(error));
		return new Response(null, { status: 500 });
	}
}
