import { createLogger } from "@kithamm/logger";
import { checkMaintenanceAuth } from "@/lib/maintenance/maintenance-auth";
import { toError } from "@/lib/to-error";
import { expireHolds } from "@/lib/waitlist/expire-holds";

const log = createLogger("maintenanceRoute");

// Called every 5 minutes by system cron on the droplet (deploy/demo-maintenance.md). Machine-to-machine, so it authenticates
// itself with a bearer secret and is left out of the proxy matcher (standards §6). nginx also refuses the path to
// anything but localhost. A missed run only delays passing spots on: the next one catches up.
export async function POST(request: Request): Promise<Response> {
	const auth = checkMaintenanceAuth(request.headers.get("authorization"), process.env.MAINTENANCE_SECRET);
	if (auth !== "ok") {
		// The reason is for the server log only; the caller gets a bare 401 either way.
		log.warn("Refused maintenance call", { reason: auth });
		return new Response(null, { status: 401 });
	}
	try {
		const { settled, remaining } = await expireHolds();
		return Response.json({ settled, remaining });
	} catch (error) {
		log.error("Hold expiry failed", {}, toError(error));
		return new Response(null, { status: 500 });
	}
}
