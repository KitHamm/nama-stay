import { STUDIO_ADDRESS } from "@/lib/email/message";
import { SITE_NAME } from "@/lib/site/metadata";

// The studio details aside on /contact. Every value is fictional; the email domain is reserved and routes nowhere.
export const STUDIO_DETAILS = {
	addressLines: ["The Old Maltings,", "Harbour Lane", "(fictional)"],
	hoursLines: ["Tuesday to Sunday", "09:00 to 19:00"],
	// hoursLines in schema.org's openingHours form, for the structured data.
	openingHours: "Tu-Su 09:00-19:00",
	email: STUDIO_ADDRESS.address,
	phone: "01234 567 890 (not in use)",
	imageDescription: "A low-slung studio door with a bench and two folded blankets outside. Overcast daylight.",
} as const;

/**
 * schema.org LocalBusiness for /contact, built from the details the aside shows so the two never disagree. The address
 * and phone keep their "(fictional)" and "(not in use)" markings.
 */
export function studioStructuredData() {
	return {
		"@context": "https://schema.org",
		"@type": "LocalBusiness",
		name: SITE_NAME,
		email: STUDIO_DETAILS.email,
		telephone: STUDIO_DETAILS.phone,
		openingHours: STUDIO_DETAILS.openingHours,
		address: { "@type": "PostalAddress", streetAddress: STUDIO_DETAILS.addressLines.join(" ") },
	};
}
