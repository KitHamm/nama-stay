// The public hostname. metadataBase uses NEXT_PUBLIC_SITE_URL (baked in at build, standards §4) and falls back to it.
export const PUBLIC_SITE_URL = "https://nama-stay.kitmakesthings.com";

export function siteUrl(): URL {
	const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim();
	if (raw) {
		try {
			return new URL(raw);
		} catch {
			// A malformed value falls back rather than failing every page's metadata.
		}
	}
	return new URL(PUBLIC_SITE_URL);
}
