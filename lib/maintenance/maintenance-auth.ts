import { createHash, timingSafeEqual } from "node:crypto";

// Shorter secrets are treated as unset: the route is never open by default or with a guessable secret.
export const MIN_MAINTENANCE_SECRET_LENGTH = 32;
const BEARER_PREFIX = "Bearer ";

export type MaintenanceAuthResult = "ok" | "not-configured" | "denied";

/**
 * Checks an Authorization header against MAINTENANCE_SECRET. "not-configured" when the secret is missing or shorter
 * than MIN_MAINTENANCE_SECRET_LENGTH (every call is refused), "denied" for a missing, malformed or wrong header.
 * Both sides are hashed to SHA-256 first, so timingSafeEqual always compares equal-length buffers and the comparison
 * reveals neither the secret's length nor how much of it matched.
 */
export function checkMaintenanceAuth(authorization: string | null, secret: string | undefined): MaintenanceAuthResult {
	if (!secret || secret.length < MIN_MAINTENANCE_SECRET_LENGTH) return "not-configured";
	if (!authorization || !authorization.startsWith(BEARER_PREFIX)) return "denied";
	const given = createHash("sha256").update(authorization.slice(BEARER_PREFIX.length)).digest();
	const expected = createHash("sha256").update(secret).digest();
	return timingSafeEqual(given, expected) ? "ok" : "denied";
}
