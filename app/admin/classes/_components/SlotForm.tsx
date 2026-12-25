"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Button } from "@/components/ui/Button";
import { ErrorSummary } from "@/components/ui/ErrorSummary";
import { Field } from "@/components/ui/Field";
import { Select } from "@/components/ui/Select";
import { useAdminNotice } from "@/app/admin/_components/AdminNotice";
import { RemoveSlotButton } from "@/app/admin/classes/_components/RemoveSlotButton";
import { createSlot, updateSlot } from "@/app/actions/studio/slots";
import { EARLIEST_START, LATEST_START, SLOT_NO_CLASS_TYPE_MESSAGE } from "@/lib/admin/studio-rules";
import type { SlotFormResponse } from "@/lib/admin/slot-form";
import type { AdminSlot } from "@/lib/dal/admin";
import type { Weekday } from "@/lib/prisma";
import { isWeekday, WEEKDAYS, WEEKDAY_LABELS } from "@/lib/studio/weekdays";

export type SlotFormValues = { weekday: Weekday; startTime: string; classTypeId: string; instructorId: string };

type SlotFormProps = {
	slot?: AdminSlot;
	classTypes: { id: string; name: string }[];
	instructors: { id: string; name: string }[];
	onDone: () => void;
};

/** The weekly schedule form in the dialog, the same shape as ClassTypeForm. Saving also regenerates the slot's sessions. */
export function SlotForm({ slot, classTypes, instructors, onDone }: SlotFormProps) {
	const showNotice = useAdminNotice();
	const [values, setValues] = useState<SlotFormValues>(
		slot
			? {
					weekday: slot.weekday,
					startTime: slot.startTime,
					classTypeId: slot.classType.id,
					instructorId: slot.instructor.id,
				}
			: {
					weekday: "MONDAY",
					startTime: "09:30",
					classTypeId: classTypes[0]?.id ?? "",
					instructorId: instructors[0]?.id ?? "",
				},
	);
	const [state, dispatch, pending] = useActionState<SlotFormResponse | undefined, FormData>(async (previous, formData) => {
		const result = slot ? await updateSlot(slot.id, previous, formData) : await createSlot(previous, formData);
		// In the action, not an effect: closing and the flash happen with the result, in the same transition.
		if (result.ok) {
			showNotice("success", result.message);
			onDone();
		}
		return result;
	}, undefined);
	const alertRef = useRef<HTMLDivElement>(null);
	// A slot needs a live class type to point at, so with none the form says so and can't be submitted.
	const noClassTypes = classTypes.length === 0;
	const submitLabel = slot ? (pending ? "Saving…" : "Save") : pending ? "Adding…" : "Add to schedule";
	const fields = state && !state.ok ? state.fields : undefined;
	const fieldErrors = [
		fields?.weekday ? { fieldId: "slot-day", message: fields.weekday } : null,
		fields?.startTime ? { fieldId: "slot-time", message: fields.startTime } : null,
		fields?.classTypeId ? { fieldId: "slot-class", message: fields.classTypeId } : null,
		fields?.instructorId ? { fieldId: "slot-instructor", message: fields.instructorId } : null,
	].filter((entry) => entry !== null);
	// A failure with no field errors (cap, gone, server, expired) is shown as an alert instead.
	const failure = state && !state.ok && fieldErrors.length === 0 ? state : null;
	useEffect(() => {
		if (state && !state.ok) alertRef.current?.focus();
	}, [state]);

	function update<K extends keyof SlotFormValues>(key: K, value: SlotFormValues[K]) {
		setValues((current) => ({ ...current, [key]: value }));
	}

	return (
		<>
			{fieldErrors.length > 0 ? (
				<div className="mb-6">
					<ErrorSummary ref={alertRef} errors={fieldErrors} />
				</div>
			) : failure ? (
				<AlertBanner ref={alertRef} focusable id="slot-form-error" tone="error" title={failure.message} className="mb-6" />
			) : null}
			{/* Not a form action: React resets an action form after every submit, refused ones included, and would show the first day, class and instructor. */}
			<form
				onSubmit={(event) => {
					event.preventDefault();
					const formData = new FormData(event.currentTarget);
					startTransition(() => dispatch(formData));
				}}
				noValidate
				className="grid gap-5"
			>
				<div className="grid gap-5 sm:grid-cols-2">
					<Select
						id="slot-day"
						name="weekday"
						label="Day"
						value={values.weekday}
						onChange={(event) => {
							if (isWeekday(event.target.value)) update("weekday", event.target.value);
						}}
						error={fields?.weekday}
					>
						{WEEKDAYS.map((day) => (
							<option key={day} value={day}>
								{WEEKDAY_LABELS[day]}
							</option>
						))}
					</Select>
					<Field
						id="slot-time"
						name="startTime"
						label="Start time"
						type="time"
						min={EARLIEST_START}
						max={LATEST_START}
						step={300}
						required
						value={values.startTime}
						onChange={(event) => update("startTime", event.target.value)}
						error={fields?.startTime}
					/>
				</div>
				<div className="grid gap-5 sm:grid-cols-2">
					<Select
						id="slot-class"
						name="classTypeId"
						label="Class"
						value={values.classTypeId}
						onChange={(event) => update("classTypeId", event.target.value)}
						error={fields?.classTypeId}
					>
						{classTypes.map((classType) => (
							<option key={classType.id} value={classType.id}>
								{classType.name}
							</option>
						))}
					</Select>
					<Select
						id="slot-instructor"
						name="instructorId"
						label="Instructor"
						value={values.instructorId}
						onChange={(event) => update("instructorId", event.target.value)}
						error={fields?.instructorId}
					>
						{instructors.map((instructor) => (
							<option key={instructor.id} value={instructor.id}>
								{instructor.name}
							</option>
						))}
					</Select>
				</div>
				{noClassTypes ? <p className="text-sm text-ink-muted">{SLOT_NO_CLASS_TYPE_MESSAGE}</p> : null}
				<div className="flex flex-wrap items-center gap-3">
					<Button type="submit" pending={pending} disabled={pending || noClassTypes}>
						{submitLabel}
					</Button>
					<Button type="button" variant="quiet" onClick={onDone}>
						Cancel
					</Button>
					{slot ? (
						<RemoveSlotButton
							id={slot.id}
							label={`${WEEKDAY_LABELS[slot.weekday]} ${slot.startTime} ${slot.classType.name}`}
							onDone={onDone}
						/>
					) : null}
				</div>
			</form>
		</>
	);
}
