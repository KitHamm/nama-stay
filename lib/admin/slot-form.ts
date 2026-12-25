import { z } from "zod";
import type { ActionFormResponse, FormFields } from "@kithamm/action-response";
import { isRecordId } from "@/lib/bookings/booking-rules";
import { EARLIEST_START, LATEST_START } from "@/lib/admin/studio-rules";
import { WEEKDAYS } from "@/lib/studio/weekdays";

const DAY_INVALID = "Pick a day.";
const TIME_INVALID = `Enter a start time between ${EARLIEST_START} and ${LATEST_START}.`;
const CLASS_INVALID = "Pick a class.";
const INSTRUCTOR_INVALID = "Pick an instructor.";

/** A start time in the studio's hours, as "HH:MM". Shared with the special session form. */
export const startTimeField = z
	.string({ error: TIME_INVALID })
	.trim()
	.regex(/^([01]\d|2[0-3]):[0-5]\d$/, { error: TIME_INVALID, abort: true })
	.refine((time) => time >= EARLIEST_START && time <= LATEST_START, { error: TIME_INVALID });
export const classTypeIdField = z
	.string({ error: CLASS_INVALID })
	.trim()
	.refine((id) => isRecordId(id), { error: CLASS_INVALID });
export const instructorIdField = z
	.string({ error: INSTRUCTOR_INVALID })
	.trim()
	.refine((id) => isRecordId(id), { error: INSTRUCTOR_INVALID });

export const slotFormSchema = z.object({
	weekday: z.enum(WEEKDAYS, { error: DAY_INVALID }),
	startTime: startTimeField,
	classTypeId: classTypeIdField,
	instructorId: instructorIdField,
});

// The action's answers for a class or instructor that isn't live in this demo, shown on the same fields.
export const SLOT_CLASS_INVALID_MESSAGE = CLASS_INVALID;
export const SLOT_INSTRUCTOR_INVALID_MESSAGE = INSTRUCTOR_INVALID;

export type SlotFormResponse = ActionFormResponse<typeof slotFormSchema.shape>;
export type SlotFormFields = FormFields<typeof slotFormSchema.shape>;

export function readSlotFormData(formData: FormData) {
	return {
		weekday: formData.get("weekday"),
		startTime: formData.get("startTime"),
		classTypeId: formData.get("classTypeId"),
		instructorId: formData.get("instructorId"),
	};
}
