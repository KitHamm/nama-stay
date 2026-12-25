import { z } from "zod";
import type { ActionFormResponse, FormFields } from "@kithamm/action-response";
import {
	CAPACITY_MAX,
	CAPACITY_MIN,
	CLASS_NAME_MAX,
	CLASS_TEXT_MAX,
	DURATION_MAX,
	DURATION_MIN,
	DURATION_STEP,
} from "@/lib/admin/studio-rules";

const NAME_REQUIRED = "Enter a name.";
const NAME_TOO_LONG = `Use ${CLASS_NAME_MAX} characters or fewer.`;
const NAME_HAS_CONTROL = "The name can't contain line breaks or hidden characters.";
const DESCRIPTION_REQUIRED = "Enter a description.";
const TEXT_TOO_LONG = `Use ${CLASS_TEXT_MAX} characters or fewer.`;
export const TEXT_HAS_CONTROL = "Remove hidden characters from this text.";
const DURATION_RANGE = `Enter minutes from ${DURATION_MIN} to ${DURATION_MAX}, in steps of ${DURATION_STEP}.`;
const CAPACITY_RANGE = `Enter a capacity from ${CAPACITY_MIN} to ${CAPACITY_MAX}.`;

// Line breaks are normalised to \n before measuring (browsers send \r\n). \n is the only control character allowed in
// the multi-line fields; the name allows none (as in contact-form).
export const MULTI_LINE_CONTROL = /^(?:\n|[^\p{Cc}])*$/u;

function requiredText(required: string) {
	return z
		.string({ error: required })
		.overwrite((text) => text.replace(/\r\n?/g, "\n"))
		.trim()
		.min(1, { error: required, abort: true })
		.max(CLASS_TEXT_MAX, { error: TEXT_TOO_LONG, abort: true })
		.regex(MULTI_LINE_CONTROL, { error: TEXT_HAS_CONTROL });
}

function optionalText() {
	return z
		.string({ error: TEXT_TOO_LONG })
		.overwrite((text) => text.replace(/\r\n?/g, "\n"))
		.trim()
		.max(CLASS_TEXT_MAX, { error: TEXT_TOO_LONG, abort: true })
		.regex(MULTI_LINE_CONTROL, { error: TEXT_HAS_CONTROL });
}

// Digits only, so "", "1.5", "-1" and "1e1" are rejected before Number turns them into a value (Number("") is 0).
function wholeNumber(message: string) {
	return z
		.string({ error: message })
		.trim()
		.regex(/^\d{1,3}$/, { error: message, abort: true })
		.transform(Number);
}

/** A class type's length and capacity, the same limits for a special session's own. */
export const durationField = wholeNumber(DURATION_RANGE).pipe(
	z
		.number()
		.min(DURATION_MIN, { error: DURATION_RANGE })
		.max(DURATION_MAX, { error: DURATION_RANGE })
		.multipleOf(DURATION_STEP, { error: DURATION_RANGE }),
);
export const capacityField = wholeNumber(CAPACITY_RANGE).pipe(
	z.number().min(CAPACITY_MIN, { error: CAPACITY_RANGE }).max(CAPACITY_MAX, { error: CAPACITY_RANGE }),
);

export const classTypeFormSchema = z.object({
	name: z
		.string({ error: NAME_REQUIRED })
		.trim()
		.min(1, { error: NAME_REQUIRED, abort: true })
		.max(CLASS_NAME_MAX, { error: NAME_TOO_LONG, abort: true })
		.regex(/^[^\p{Cc}]*$/u, { error: NAME_HAS_CONTROL }),
	blurb: requiredText(DESCRIPTION_REQUIRED),
	whoFor: optionalText(),
	ownerNote: optionalText(),
	durationMinutes: wholeNumber(DURATION_RANGE).pipe(
		z
			.number()
			.min(DURATION_MIN, { error: DURATION_RANGE })
			.max(DURATION_MAX, { error: DURATION_RANGE })
			.multipleOf(DURATION_STEP, { error: DURATION_RANGE }),
	),
	capacity: wholeNumber(CAPACITY_RANGE).pipe(
		z.number().min(CAPACITY_MIN, { error: CAPACITY_RANGE }).max(CAPACITY_MAX, { error: CAPACITY_RANGE }),
	),
	ownerAttends: z.boolean(),
});

export type ClassTypeFormResponse = ActionFormResponse<typeof classTypeFormSchema.shape>;
export type ClassTypeFormFields = FormFields<typeof classTypeFormSchema.shape>;

/** The form's raw values. The optional texts are empty when missing; the checkbox is on only when sent as "on". */
export function readClassTypeFormData(formData: FormData) {
	return {
		name: formData.get("name"),
		blurb: formData.get("blurb"),
		whoFor: formData.get("whoFor") ?? "",
		ownerNote: formData.get("ownerNote") ?? "",
		durationMinutes: formData.get("durationMinutes"),
		capacity: formData.get("capacity"),
		ownerAttends: formData.get("ownerAttends") === "on",
	};
}
