import type { NextConfig } from "next";

const nextConfig: NextConfig = {
	output: "standalone",
	// MUST match the local dev domain in the Windows hosts file (§8). Without it Next blocks dev requests.
	allowedDevOrigins: ["nama-stay.local"],
	devIndicators: false,
	// Images are shipped pre-sized (no uploads in this project), so the optimizer stays off on the small server.
	images: { unoptimized: true },
	// Every response, HTML or not, says noindex (the robots metadata only reaches HTML pages).
	async headers() {
		return [{ source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] }];
	},
};

export default nextConfig;
