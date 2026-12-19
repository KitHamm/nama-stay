import { STUDIO_ADDRESS } from "@/lib/email/message";

// The studio details aside on /contact. Every value is fictional; the email domain is reserved and routes nowhere.
export const STUDIO_DETAILS = {
	addressLines: ["The Old Maltings,", "Harbour Lane", "(fictional)"],
	hoursLines: ["Tuesday to Sunday", "09:00 to 19:00"],
	email: STUDIO_ADDRESS.address,
	phone: "01234 567 890 (not in use)",
	imageDescription: "A low-slung studio door with a bench and two folded blankets outside. Overcast daylight.",
} as const;
