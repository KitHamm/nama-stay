import { createHmac } from "node:crypto";

/**
 * The visitor's IP as nginx saw it: X-Real-IP, or the last X-Forwarded-For entry (the one nginx appended). Never the
 * first entry, which the client controls. "unknown" when neither is present (only outside nginx).
 */
export function getClientIp(headers: Pick<Headers, "get"> | null | undefined): string {
	const real = headers?.get("x-real-ip")?.trim();
	if (real) return real;
	const forwarded = headers
		?.get("x-forwarded-for")
		?.split(",")
		.map((part) => part.trim())
		.filter(Boolean);
	return forwarded?.at(-1) ?? "unknown";
}

/**
 * IPs are stored only as this keyed hash. AUTH_SECRET is the key (domain-separated by the "ip:" prefix), so no new
 * secret is needed and the hash can't be reversed by trying every IPv4 address without it.
 */
export function hashIp(ip: string): string {
	const secret = process.env.AUTH_SECRET;
	if (!secret) throw new Error("AUTH_SECRET is not set");
	return createHmac("sha256", secret).update(`ip:${ip}`).digest("hex");
}
