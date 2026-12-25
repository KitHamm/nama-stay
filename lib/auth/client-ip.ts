import { createHmac } from "node:crypto";

/**
 * The visitor's IP as nginx saw it: X-Real-IP, or the last X-Forwarded-For entry (the one nginx appended). Never the
 * first entry, which the client controls. "unknown" when neither is present (only outside nginx). Behind Cloudflare
 * this is the visitor only with nginx's real_ip step (docs/deployment.md step 7).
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
 * Expands an IPv6 address to eight 4-digit hex groups, or null when it isn't one we can read. An embedded dotted IPv4
 * tail (::ffff:1.2.3.4) becomes its two groups first.
 */
function expandIpv6(address: string): string[] | null {
	let text = address;
	const tail = /(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(text);
	if (tail) {
		const [a, b, c, d] = tail.slice(1).map(Number);
		text = `${text.slice(0, tail.index)}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
	}
	const halves = text.split("::");
	if (halves.length > 2) return null;
	const head = halves[0] ? halves[0].split(":") : [];
	const after = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
	const filler = halves.length === 2 ? 8 - head.length - after.length : 0;
	const groups = [...head, ...Array<string>(Math.max(filler, 0)).fill("0"), ...after];
	if (groups.length !== 8 || !groups.every((group) => /^[0-9a-f]{1,4}$/.test(group))) return null;
	return groups.map((group) => group.padStart(4, "0"));
}

/**
 * The part of an IP that identifies one visitor for the per-IP limits. IPv6 is bucketed by its /64 (one household or
 * one connection's addresses share it, and a visitor can't mint new buckets by changing the host part). IPv4-mapped
 * IPv6 counts as its IPv4 address. IPv4 and anything unreadable are returned unchanged, so their hashes don't move.
 */
export function ipBucket(ip: string): string {
	const address = ip.trim().toLowerCase().split("%")[0];
	if (!address.includes(":")) return ip;
	const groups = expandIpv6(address);
	if (!groups) return ip;
	const isMapped = groups.slice(0, 5).every((group) => group === "0000") && groups[5] === "ffff";
	if (isMapped) {
		const [high, low] = groups.slice(6).map((group) => parseInt(group, 16));
		return [high >> 8, high & 0xff, low >> 8, low & 0xff].join(".");
	}
	return `${groups.slice(0, 4).join(":")}::/64`;
}

/**
 * IPs are stored only as this keyed hash. AUTH_SECRET is the key (domain-separated by the "ip:" prefix), so no new
 * secret is needed and the hash can't be reversed by trying every IPv4 address without it. The hash is of the
 * ipBucket, so every IPv6 address in one /64 is the same visitor.
 */
export function hashIp(ip: string): string {
	const secret = process.env.AUTH_SECRET;
	if (!secret) throw new Error("AUTH_SECRET is not set");
	return createHmac("sha256", secret)
		.update(`ip:${ipBucket(ip)}`)
		.digest("hex");
}
