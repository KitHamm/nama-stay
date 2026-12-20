/** A URL-style slug of `text`: lower case, accents dropped, runs of anything else become "-", at most 50 characters. */
export function slugify(text: string, fallback: string): string {
	const slug = text
		.normalize("NFKD")
		.replace(/\p{M}/gu, "")
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "")
		.slice(0, 50)
		// The slice can leave a trailing "-" behind.
		.replace(/-+$/, "");
	return slug === "" ? fallback : slug;
}

/** `base`, or `base-2`, `base-3`, ... : the first not in `taken`. */
export function uniqueSlug(base: string, taken: ReadonlySet<string>): string {
	if (!taken.has(base)) return base;
	let suffix = 2;
	while (taken.has(`${base}-${suffix}`)) suffix++;
	return `${base}-${suffix}`;
}
