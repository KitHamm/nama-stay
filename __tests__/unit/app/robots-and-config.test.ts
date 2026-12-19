import { describe, expect, it } from "vitest";
import nextConfig from "@/next.config";
import robots from "@/app/robots";

describe("robots.ts", () => {
	it("allows all crawling and lists no sitemap", () => {
		const result = robots();
		expect(result.rules).toEqual({ userAgent: "*", allow: "/" });
		expect(result.sitemap).toBeUndefined();
	});
});

describe("next.config headers", () => {
	it("sends X-Robots-Tag noindex, nofollow on every path", async () => {
		const headers = await nextConfig.headers?.();
		expect(headers).toContainEqual({
			source: "/:path*",
			headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
		});
	});
});
