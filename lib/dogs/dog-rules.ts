// The dog limits and user-facing strings, in one place so the form, the actions and the pages say the same thing.

export const MAX_DOGS = 10;
export const DOG_NAME_MAX = 30;
export const DOG_BREED_MAX = 60;
export const DOG_NOTES_MAX = 500;
export const DOG_AGE_MAX = 30;
export const AVATAR_COUNT = 8;

export const DOG_CAP_MESSAGE = `You can have up to ${MAX_DOGS} dogs. Remove one to add another.`;
export const DOG_CAP_NOTE = `You have ${MAX_DOGS} dogs, the most one account can hold. Remove one to add another.`;
export const DOG_GONE_MESSAGE = "This dog is no longer on your account.";
export const DOG_SAVE_FAILED_MESSAGE = "We could not save your dog. Try again in a moment.";
export const DOG_FORM_INVALID_MESSAGE = "Fix the problems with this form.";

/** "6 years", "1 year", or "under 1 year" for 0. */
export function formatDogAge(ageYears: number): string {
	if (ageYears === 0) return "under 1 year";
	return `${ageYears} ${ageYears === 1 ? "year" : "years"}`;
}
