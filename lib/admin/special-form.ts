import { z } from "zod";
import type { ActionFormResponse, FormFields } from "@kithamm/action-response";
import { parseCalendarDateKey } from "@/lib/dates/london-time";
import { durationField, capacityField, MULTI_LINE_CONTROL, TEXT_HAS_CONTROL } from "@/lib/admin/class-type-form";
import { classTypeIdField, instructorIdField, startTimeField } from "@/lib/admin/slot-form";
import { SPECIAL_NOTE_MAX, SPECIAL_TITLE_MAX } from "@/lib/admin/studio-rules";

const TITLE_REQUIRED = "Enter a title.";
const TITLE_TOO_LONG = `Use ${SPECIAL_TITLE_MAX} characters or fewer.`;
const TITLE_HAS_CONTROL = "The title can't contain line breaks or hidden characters.";
const NOTE_TOO_LONG = `Use ${SPECIAL_NOTE_MAX} characters or fewer.`;
const DATE_INVALID = "Pick a date.";

export const specialFormSchema = z.object({
	title: z
		.string({ error: TITLE_REQUIRED })
		.trim()
		.min(1, { error: TITLE_REQUIRED, abort: true })
		.max(SPECIAL_TITLE_MAX, { error: TITLE_TOO_LONG, abort: true })
		.regex(/^[^\p{Cc}]*$/u, { error: TITLE_HAS_CONTROL }),
	// Line breaks are normalised to \n before measuring, as in class-type-form. An empty note is stored as null.
	note: z
		.string({ error: NOTE_TOO_LONG })
		.overwrite((text) => text.replace(/\r\n?/g, "\n"))
		.trim()
		.max(SPECIAL_NOTE_MAX, { error: NOTE_TOO_LONG, abort: true })
		.regex(MULTI_LINE_CONTROL, { error: TEXT_HAS_CONTROL })
		.transform((text) => (text === "" ? null : text)),
	classTypeId: classTypeIdField,
	instructorId: instructorIdField,
	date: z
		.string({ error: DATE_INVALID })
		.trim()
		.transform((value, ctx) => {
			const date = parseCalendarDateKey(value);
			if (date) return date;
			ctx.addIssue({ code: "custom", message: DATE_INVALID });
			return z.NEVER;
		}),
	startTime: startTimeField,
	durationMinutes: durationField,
	capacity: capacityField,
});

/** The only fields that can change once a dog is booked, held or waiting. */
export const specialTextSchema = specialFormSchema.pick({ title: true, note: true });

export type SpecialFormResponse = ActionFormResponse<typeof specialFormSchema.shape>;
export type SpecialFormFields = FormFields<typeof specialFormSchema.shape>;

/** The form's raw values. The note is empty when missing. */
export function readSpecialFormData(formData: FormData) {
	return {
		title: formData.get("title"),
		note: formData.get("note") ?? "",
		classTypeId: formData.get("classTypeId"),
		instructorId: formData.get("instructorId"),
		date: formData.get("date"),
		startTime: formData.get("startTime"),
		durationMinutes: formData.get("durationMinutes"),
		capacity: formData.get("capacity"),
	};
}
