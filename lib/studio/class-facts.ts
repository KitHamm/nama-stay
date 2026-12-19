import type { StudioClassType } from "@/lib/studio/template";

/** The text up to and including the first ". ", or all of it: the Home card shows one sentence of the blurb. */
export function firstSentence(text: string): string {
	const end = text.indexOf(". ");
	return end === -1 ? text : text.slice(0, end + 1);
}

/** "8 dogs", or "6 dog and owner pairs" for a class the owner joins. Singular for 1. */
export function capacityLabel({ capacity, ownerAttends }: Pick<StudioClassType, "capacity" | "ownerAttends">): string {
	if (ownerAttends) return `${capacity} dog and owner ${capacity === 1 ? "pair" : "pairs"}`;
	return `${capacity} ${capacity === 1 ? "dog" : "dogs"}`;
}

/** "Joins in on the mat" when the owner attends, otherwise "Does not take part." and the owner note. */
export function ownerLabel({ ownerAttends, ownerNote }: Pick<StudioClassType, "ownerAttends" | "ownerNote">): string {
	return ownerAttends ? "Joins in on the mat" : `Does not take part. ${ownerNote}`.trim();
}
