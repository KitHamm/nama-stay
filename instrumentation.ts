import { createLogger } from "@kithamm/logger";
import type { Instrumentation } from "next";
import { toError } from "@/lib/to-error";

const log = createLogger("requestError");

/**
 * Every server error (render, route handler, action, proxy) is logged here with the project logger, so the error pages
 * can show visitors nothing. Logs the path and route only: headers carry the session cookie and are never logged.
 * The query string is dropped too: a token in a URL would otherwise reach the log.
 */
export const onRequestError: Instrumentation.onRequestError = (error, request, context) => {
	const digest = typeof error === "object" && error !== null && "digest" in error ? String(error.digest) : undefined;
	log.error(
		"Request failed",
		{ path: request.path.split("?")[0], method: request.method, routePath: context.routePath, routeType: context.routeType, digest },
		toError(error),
	);
};
