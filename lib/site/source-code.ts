/**
 * The public source repository from SOURCE_CODE_URL, without a trailing slash, or null when unset or not an https URL.
 * Source links render only when this is set, so nothing points at the repository while it is private.
 */
export function sourceCodeUrl(): string | null {
	const raw = process.env.SOURCE_CODE_URL?.trim();
	if (!raw) return null;
	let url: URL;
	try {
		url = new URL(raw);
	} catch {
		return null;
	}
	if (url.protocol !== "https:") return null;
	return url.toString().replace(/\/+$/, "");
}

/** Where to report a problem: the repository's issues page, or null without a source URL. */
export function sourceIssuesUrl(): string | null {
	const base = sourceCodeUrl();
	return base ? `${base}/issues` : null;
}
