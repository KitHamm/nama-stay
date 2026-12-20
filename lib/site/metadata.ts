import type { Metadata } from "next";

export const SITE_NAME = "Nama-Stay";

// The preview image for shared links: the home hero, which every page can share. Relative, so it resolves on metadataBase.
const PREVIEW_IMAGE = "/images/home/hero.webp";

type PageMeta = { title: string; description: string; path: string; absoluteTitle?: boolean };

/** Title, description, canonical URL and Open Graph basics for a public page. Relative URLs resolve on metadataBase. */
export function pageMetadata({ title, description, path, absoluteTitle = false }: PageMeta): Metadata {
	return {
		title: absoluteTitle ? { absolute: title } : title,
		description,
		alternates: { canonical: path },
		// A page's openGraph replaces the layout's, so the shared fields are repeated here.
		openGraph: {
			type: "website",
			siteName: SITE_NAME,
			locale: "en_GB",
			url: path,
			title: absoluteTitle ? title : `${title} · ${SITE_NAME}`,
			description,
			images: [PREVIEW_IMAGE],
		},
		// Shared links show the large image card, not a small thumbnail with no preview.
		twitter: { card: "summary_large_image" },
	};
}
