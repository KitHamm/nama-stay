import type { NextConfig } from "next";

const nextConfig: NextConfig = {
	output: "standalone",
	// MUST match the local dev domain in the Windows hosts file (§8). Without it Next blocks dev requests.
	allowedDevOrigins: ["nama-stay.local"],
	devIndicators: false,
	// Images are shipped pre-sized (no uploads in this project), so the optimizer stays off on the small server.
	images: { unoptimized: true },
	async headers() {
		return [
			{
				source: "/:path*",
				headers: [
					{ key: "Strict-Transport-Security", value: "max-age=63072000" },
					{ key: "X-Content-Type-Options", value: "nosniff" },
					{ key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
					{ key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
				],
			},
			// Every response, HTML or not, says noindex (the robots metadata only reaches HTML pages).
			{ source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
		];
	},
};

export default nextConfig;
