import type { MetadataRoute } from "next";

// Crawling is allowed so crawlers can read the noindex; there is no sitemap on purpose (the site is not to be indexed).
export default function robots(): MetadataRoute.Robots {
	return { rules: { userAgent: "*", allow: "/" } };
}
