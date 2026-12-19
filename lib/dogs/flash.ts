import { DOG_NAME_MAX } from "@/lib/dogs/dog-rules";

// The "Biscuit has been added." flash after a dog action redirects to My dogs. It rides in a cookie, which Next forwards
// to the redirected page's render. DogFlash deletes it once shown.
export const DOG_FLASH_COOKIE = "dog-flash";
export const DOG_FLASH_PATH = "/dogs";
export const DOG_FLASH_MAX_AGE_SECONDS = 60;

export type DogFlashKind = "added" | "updated" | "removed";

function isFlashKind(value: unknown): value is DogFlashKind {
	return value === "added" || value === "updated" || value === "removed";
}

export function encodeDogFlash(kind: DogFlashKind, name: string): string {
	return JSON.stringify({ kind, name });
}

/** The flash text for a cookie value, or null when there is none or it isn't one the dog actions wrote. */
export function dogFlashMessage(value: string | undefined): string | null {
	if (!value) return null;
	let parsed: unknown;
	try {
		parsed = JSON.parse(value);
	} catch {
		return null;
	}
	if (typeof parsed !== "object" || parsed === null || !("kind" in parsed) || !("name" in parsed)) return null;
	const { kind, name } = parsed;
	if (!isFlashKind(kind) || typeof name !== "string" || name.length === 0 || name.length > DOG_NAME_MAX) return null;
	return `${name} has been ${kind}.`;
}
