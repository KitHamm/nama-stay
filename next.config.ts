import type { NextConfig } from "next";

const nextConfig: NextConfig = {
	output: "standalone",
	// MUST match the local dev domain in the Windows hosts file (§8). Without it Next blocks dev requests.
	allowedDevOrigins: ["nama-stay.local"],
	devIndicators: false,
	// Images are shipped pre-sized (no uploads in this project), so the optimizer stays off on the small server.
	images: { unoptimized: true },
};

export default nextConfig;
