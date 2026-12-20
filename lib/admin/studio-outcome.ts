import { STUDIO_FORM_INVALID_MESSAGE } from "@/lib/admin/studio-rules";

/**
 * A studio transaction's answer when the write happened: the message to show and the id that was written (for the log).
 * `IdKey` names the id's field, so each action keeps its own (classTypeId, slotId).
 */
export type Done<IdKey extends string> = { ok: true; message: string } & Record<IdKey, string>;

/** A transaction's answer when it refused the write for a reason (logged, never shown raw). */
export type Refused<R> = { ok: false; reason: string; response: R };

/**
 * A refusal that names the form fields it is about. The form shows the summary, not a separate alert, so these
 * messages are the only text the user sees. Shared by the class type and slot actions.
 */
export function fieldRefusal<F extends Record<string, string>>(fields: F) {
	return { ok: false as const, message: STUDIO_FORM_INVALID_MESSAGE, fields, code: "CONFLICT" as const };
}
