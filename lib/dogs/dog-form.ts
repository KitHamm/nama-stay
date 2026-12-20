import { z } from "zod";
import type { ActionFormResponse } from "@kithamm/action-response";
import { AVATAR_COUNT, DOG_AGE_MAX, DOG_BREED_MAX, DOG_NAME_MAX, DOG_NOTES_MAX } from "@/lib/dogs/dog-rules";

const NAME_REQUIRED = "Enter your dog's name.";
const BREED_REQUIRED = "Enter a breed. 'Not sure' is fine.";
const AGE_REQUIRED = "Enter an age. Use 0 for under one year.";
const AGE_RANGE = `Enter a whole number from 0 to ${DOG_AGE_MAX}.`;
// Only a tampered request can send another value: the picker always has one selected.
const AVATAR_INVALID = "Pick one of the avatars.";

// Every field is trimmed, so whitespace only counts as empty. Age is checked as digits before it becomes a number, so
// "", "two", "1.5", "-1" and "1e1" are all rejected (Number("") would be 0).
export const dogFormSchema = z.object({
	name: z
		.string({ error: NAME_REQUIRED })
		.trim()
		.min(1, { error: NAME_REQUIRED, abort: true })
		.max(DOG_NAME_MAX, { error: `Use ${DOG_NAME_MAX} characters or fewer.` }),
	breed: z
		.string({ error: BREED_REQUIRED })
		.trim()
		.min(1, { error: BREED_REQUIRED, abort: true })
		.max(DOG_BREED_MAX, { error: `Use ${DOG_BREED_MAX} characters or fewer.` }),
	ageYears: z
		.string({ error: AGE_REQUIRED })
		.trim()
		.min(1, { error: AGE_REQUIRED, abort: true })
		.regex(/^\d{1,2}$/, { error: AGE_RANGE, abort: true })
		.transform(Number)
		.pipe(z.number().max(DOG_AGE_MAX, { error: AGE_RANGE })),
	notes: z
		.string({ error: `Use ${DOG_NOTES_MAX} characters or fewer.` })
		.trim()
		.max(DOG_NOTES_MAX, { error: `Use ${DOG_NOTES_MAX} characters or fewer.` })
		.transform((notes) => (notes === "" ? null : notes)),
	avatar: z
		.string({ error: AVATAR_INVALID })
		.regex(new RegExp(`^[0-${AVATAR_COUNT - 1}]$`), { error: AVATAR_INVALID })
		.transform(Number),
});

export type DogFormResponse = ActionFormResponse<typeof dogFormSchema.shape>;

/** The form's raw values. Notes is optional, so a missing field is empty rather than an error. */
export function readDogFormData(formData: FormData) {
	return {
		name: formData.get("name"),
		breed: formData.get("breed"),
		ageYears: formData.get("ageYears"),
		notes: formData.get("notes") ?? "",
		avatar: formData.get("avatar"),
	};
}
