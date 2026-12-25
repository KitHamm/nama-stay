"use client";

import Link from "next/link";
import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { ActionResponse } from "@kithamm/action-response";
import { AvatarPicker } from "@/app/dogs/_components/AvatarPicker";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Button } from "@/components/ui/Button";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ErrorSummary } from "@/components/ui/ErrorSummary";
import { Field } from "@/components/ui/Field";
import { TextArea } from "@/components/ui/TextArea";
import type { DogFormResponse } from "@/lib/dogs/dog-form";
import { formWithoutReset } from "@/lib/site/form-without-reset";
import { useUnsavedChangesGuard } from "@/lib/site/unsaved-changes";

export type DogFormValues = { name: string; breed: string; ageYears: string; notes: string; avatar: number };

type DogFormProps = {
	initial: DogFormValues;
	saveAction: (previous: DogFormResponse | undefined, formData: FormData) => Promise<DogFormResponse>;
	submitLabel: string;
	pendingLabel: string;
	/** Edit only: the saved name (for the dialog title) and the remove action, bound to the dog's id. */
	remove?: { dogName: string; action: () => Promise<ActionResponse> };
};

type Intent = { kind: "save"; formData: FormData } | { kind: "remove" };

const UNSAVED_CHANGES_MESSAGE = "Leave this page? Your changes to this dog won't be saved.";

function differs(values: DogFormValues, initial: DogFormValues): boolean {
	return (
		values.name !== initial.name ||
		values.breed !== initial.breed ||
		values.ageYears !== initial.ageYears ||
		values.notes !== initial.notes ||
		values.avatar !== initial.avatar
	);
}

/** The fields as submitted, untrimmed, so the form can go on showing exactly what was typed. */
function submittedValues(formData: FormData): DogFormValues {
	const text = (name: string) => {
		const value = formData.get(name);
		return typeof value === "string" ? value : "";
	};
	return {
		name: text("name"),
		breed: text("breed"),
		ageYears: text("ageYears"),
		notes: text("notes"),
		avatar: Number(text("avatar")),
	};
}

export function DogForm({ initial, saveAction, submitLabel, pendingLabel, remove }: DogFormProps) {
	const [state, dispatch, pending] = useActionState<DogFormResponse | undefined, Intent>(async (previous, intent) => {
		if (intent.kind === "remove") return remove ? remove.action() : previous;
		return saveAction(previous, intent.formData);
	}, undefined);
	// Which button started the action in flight, so only that one shows busy. Set in event handlers, never in an effect.
	const [lastIntent, setLastIntent] = useState<Intent["kind"]>("save");
	// Controlled, so the unsaved-changes guard can compare them with what the
	// page opened with. formWithoutReset keeps them, the avatar included, after a refused save.
	const [values, setValues] = useState(initial);
	// Typed values (up to 500 characters of notes) are lost on any navigation away, so ask first while they differ
	// from what the page opened with. A successful save or removal leaves by the action's redirect, which isn't a
	// link click, so it never asks.
	useUnsavedChangesGuard(differs(values, initial), UNSAVED_CHANGES_MESSAGE);
	const alertRef = useRef<HTMLDivElement>(null);
	const fields = state && !state.ok ? state.fields : undefined;
	const fieldErrors = [
		fields?.name ? { fieldId: "dog-name", message: fields.name } : null,
		fields?.breed ? { fieldId: "dog-breed", message: fields.breed } : null,
		fields?.ageYears ? { fieldId: "dog-age", message: fields.ageYears } : null,
		fields?.notes ? { fieldId: "dog-notes", message: fields.notes } : null,
		fields?.avatar ? { fieldId: "dog-avatar-0", message: fields.avatar } : null,
	].filter((entry) => entry !== null);
	const failure = state && !state.ok && fieldErrors.length === 0 ? state : null;
	const saving = pending && lastIntent === "save";
	const removing = pending && lastIntent === "remove";
	// Every failure moves focus to the summary or the alert, so keyboard and screen reader users land on what went wrong.
	useEffect(() => {
		if (state && !state.ok) alertRef.current?.focus();
	}, [state]);

	function update<K extends keyof DogFormValues>(key: K, value: DogFormValues[K]) {
		setValues((current) => ({ ...current, [key]: value }));
	}

	function save(formData: FormData) {
		// A save made before the page was ready arrives here with values React never saw typed. Take them on at once, before the
		// pending state renders, or that render would put the opening values back in the fields.
		flushSync(() => {
			setValues(submittedValues(formData));
			setLastIntent("save");
		});
		dispatch({ kind: "save", formData });
	}

	return (
		<>
			{fieldErrors.length > 0 ? (
				<div className="mb-6">
					<ErrorSummary ref={alertRef} errors={fieldErrors} />
				</div>
			) : failure ? (
				<AlertBanner ref={alertRef} focusable id="dog-form-error" tone="error" title={failure.message} className="mb-6">
					{failure.code === "NOT_FOUND" ? (
						<p>
							<Link href="/dogs">Go to My dogs</Link>
						</p>
					) : null}
					{failure.code === "EXPIRED" ? (
						<p>
							<Link href="/sign-in">Create a new demo account</Link>
						</p>
					) : null}
				</AlertBanner>
			) : null}
			<form {...formWithoutReset(save)} noValidate>
				<Field
					id="dog-name"
					name="name"
					label="Name"
					autoComplete="off"
					required
					value={values.name}
					onChange={(event) => update("name", event.target.value)}
					error={fields?.name}
				/>
				<div className="mt-5 grid gap-5 sm:grid-cols-2">
					<Field
						id="dog-breed"
						name="breed"
						label="Breed"
						hint="A cross or 'not sure' is fine."
						required
						value={values.breed}
						onChange={(event) => update("breed", event.target.value)}
						error={fields?.breed}
					/>
					<Field
						id="dog-age"
						name="ageYears"
						label="Age in years"
						hint="Enter 0 for under one year."
						inputMode="numeric"
						autoComplete="off"
						required
						value={values.ageYears}
						onChange={(event) => update("ageYears", event.target.value)}
						error={fields?.ageYears}
					/>
				</div>
				<div className="mt-5">
					<TextArea
						id="dog-notes"
						name="notes"
						label="Notes"
						optional
						hint="Anything the instructor should know: nerves, joints, favourite corner."
						value={values.notes}
						onChange={(event) => update("notes", event.target.value)}
						error={fields?.notes}
					/>
				</div>
				<AvatarPicker
					className="mt-6"
					value={values.avatar}
					onChange={(avatar) => update("avatar", avatar)}
					error={fields?.avatar}
				/>
				<div className="mt-8 flex flex-wrap items-center gap-3">
					<Button type="submit" pending={saving} disabled={pending}>
						{saving ? pendingLabel : submitLabel}
					</Button>
					<ButtonLink href="/dogs" variant="quiet">
						Cancel
					</ButtonLink>
					{remove ? (
						<ConfirmDialog
							triggerLabel={removing ? "Removing…" : "Remove dog"}
							triggerVariant="danger-quiet"
							triggerClassName="ms-auto"
							triggerPending={removing}
							title={`Remove ${remove.dogName}?`}
							confirmLabel="Remove dog"
							cancelLabel="Keep dog"
							onConfirm={() => {
								setLastIntent("remove");
								startTransition(() => dispatch({ kind: "remove" }));
							}}
						>
							Upcoming bookings and waitlist places for this dog will be cancelled. Past bookings stay in your history.
						</ConfirmDialog>
					) : null}
				</div>
			</form>
		</>
	);
}
