"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { ErrorSummary } from "@/components/ui/ErrorSummary";
import { Field } from "@/components/ui/Field";
import { TextArea } from "@/components/ui/TextArea";
import { useAdminNotice } from "@/app/admin/_components/AdminNotice";
import { createClassType, updateClassType } from "@/app/actions/studio/class-types";
import type { ClassTypeFormResponse } from "@/lib/admin/class-type-form";
import type { AdminClassType } from "@/lib/dal/admin";

export type ClassTypeFormValues = {
	name: string;
	blurb: string;
	whoFor: string;
	ownerNote: string;
	durationMinutes: string;
	capacity: string;
	ownerAttends: boolean;
};

type ClassTypeFormProps = { classType?: AdminClassType; onDone: () => void };

const DEFAULT_VALUES: ClassTypeFormValues = {
	name: "",
	blurb: "",
	whoFor: "",
	ownerNote: "",
	durationMinutes: "45",
	capacity: "6",
	ownerAttends: false,
};

/** The class type form in the dialog, modelled on DogForm: controlled values, an error summary and a failure alert. */
export function ClassTypeForm({ classType, onDone }: ClassTypeFormProps) {
	const showNotice = useAdminNotice();
	const [values, setValues] = useState<ClassTypeFormValues>(
		classType
			? {
					name: classType.name,
					blurb: classType.blurb,
					whoFor: classType.whoFor,
					ownerNote: classType.ownerNote,
					durationMinutes: String(classType.durationMinutes),
					capacity: String(classType.capacity),
					ownerAttends: classType.ownerAttends,
				}
			: DEFAULT_VALUES,
	);
	const [state, dispatch, pending] = useActionState<ClassTypeFormResponse | undefined, FormData>(async (previous, formData) => {
		const result = classType ? await updateClassType(classType.id, previous, formData) : await createClassType(previous, formData);
		// In the action, not an effect: closing and the flash happen with the result, in the same transition.
		if (result.ok) {
			showNotice("success", result.message);
			onDone();
		}
		return result;
	}, undefined);
	const alertRef = useRef<HTMLDivElement>(null);
	const submitLabel = classType ? (pending ? "Saving…" : "Save") : pending ? "Adding…" : "Add class type";
	const fields = state && !state.ok ? state.fields : undefined;
	const fieldErrors = [
		fields?.name ? { fieldId: "class-name", message: fields.name } : null,
		fields?.blurb ? { fieldId: "class-blurb", message: fields.blurb } : null,
		fields?.whoFor ? { fieldId: "class-who-for", message: fields.whoFor } : null,
		fields?.ownerNote ? { fieldId: "class-owner-note", message: fields.ownerNote } : null,
		fields?.durationMinutes ? { fieldId: "class-duration", message: fields.durationMinutes } : null,
		fields?.capacity ? { fieldId: "class-capacity", message: fields.capacity } : null,
	].filter((entry) => entry !== null);
	// A failure with no field errors (cap, gone, server, expired) is shown as an alert instead.
	const failure = state && !state.ok && fieldErrors.length === 0 ? state : null;
	// Every failure moves focus to the summary or the alert. Effects only move focus, so no state is set here.
	useEffect(() => {
		if (state && !state.ok) alertRef.current?.focus();
	}, [state]);

	function update<K extends keyof ClassTypeFormValues>(key: K, value: ClassTypeFormValues[K]) {
		setValues((current) => ({ ...current, [key]: value }));
	}

	return (
		<>
			{fieldErrors.length > 0 ? (
				<div className="mb-6">
					<ErrorSummary ref={alertRef} errors={fieldErrors} />
				</div>
			) : failure ? (
				<AlertBanner ref={alertRef} focusable id="class-type-form-error" tone="error" title={failure.message} className="mb-6" />
			) : null}
			{/* Not a form action: React resets an action form after every submit, refused ones included, and would clear the owner-attends box. */}
			<form
				onSubmit={(event) => {
					event.preventDefault();
					const formData = new FormData(event.currentTarget);
					startTransition(() => dispatch(formData));
				}}
				noValidate
				className="grid gap-5"
			>
				<Field
					id="class-name"
					name="name"
					label="Name"
					autoComplete="off"
					required
					value={values.name}
					onChange={(event) => update("name", event.target.value)}
					error={fields?.name}
				/>
				<TextArea
					id="class-blurb"
					name="blurb"
					label="Description"
					required
					value={values.blurb}
					onChange={(event) => update("blurb", event.target.value)}
					error={fields?.blurb}
				/>
				<TextArea
					id="class-who-for"
					name="whoFor"
					label="Who it's for"
					optional
					value={values.whoFor}
					onChange={(event) => update("whoFor", event.target.value)}
					error={fields?.whoFor}
				/>
				<TextArea
					id="class-owner-note"
					name="ownerNote"
					label="Owner note"
					optional
					hint="Shown on the Classes page when the owner doesn't join in."
					value={values.ownerNote}
					onChange={(event) => update("ownerNote", event.target.value)}
					error={fields?.ownerNote}
				/>
				<div className="grid gap-5 sm:grid-cols-2">
					<Field
						id="class-duration"
						name="durationMinutes"
						label="Duration (minutes)"
						inputMode="numeric"
						autoComplete="off"
						required
						value={values.durationMinutes}
						onChange={(event) => update("durationMinutes", event.target.value)}
						error={fields?.durationMinutes}
					/>
					<Field
						id="class-capacity"
						name="capacity"
						label="Capacity"
						inputMode="numeric"
						autoComplete="off"
						required
						value={values.capacity}
						onChange={(event) => update("capacity", event.target.value)}
						error={fields?.capacity}
					/>
				</div>
				<Checkbox
					id="class-owner-attends"
					name="ownerAttends"
					label="Owner attends (Doga style)"
					checked={values.ownerAttends}
					onChange={(event) => update("ownerAttends", event.target.checked)}
				/>
				<div className="flex flex-wrap items-center gap-3">
					<Button type="submit" pending={pending} disabled={pending}>
						{submitLabel}
					</Button>
					<Button type="button" variant="quiet" onClick={onDone}>
						Cancel
					</Button>
				</div>
			</form>
		</>
	);
}
