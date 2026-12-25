"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Button } from "@/components/ui/Button";
import Link from "next/link";
import { ErrorSummary } from "@/components/ui/ErrorSummary";
import { Field } from "@/components/ui/Field";
import { Select } from "@/components/ui/Select";
import { TextArea } from "@/components/ui/TextArea";
import { useAdminNotice } from "@/app/admin/_components/AdminNotice";
import { RemoveSpecialButton } from "@/app/admin/classes/_components/RemoveSpecialButton";
import { createSpecial, updateSpecial, updateSpecialText } from "@/app/actions/studio/specials";
import { adminSessionPath } from "@/lib/admin/paths";
import {
	EARLIEST_START,
	LATEST_START,
	SLOT_NO_CLASS_TYPE_MESSAGE,
	SPECIAL_LOCKED_HINT,
	SPECIAL_TITLE_MAX,
	specialLeftList,
} from "@/lib/admin/studio-rules";
import type { SpecialFormResponse } from "@/lib/admin/special-form";
import type { AdminSpecial } from "@/lib/dal/admin";
import { calendarDateKey, formatLondonTime, londonDateOf } from "@/lib/dates/london-time";

type SpecialFormValues = {
	title: string;
	note: string;
	classTypeId: string;
	instructorId: string;
	date: string;
	startTime: string;
	durationMinutes: string;
	capacity: string;
};

type ClassChoice = { id: string; name: string; durationMinutes: number; capacity: number };

type SpecialFormProps = {
	special?: AdminSpecial;
	classTypes: ClassChoice[];
	instructors: { id: string; name: string }[];
	/** The dates the form allows: today to the end of the demo's window, as "YYYY-MM-DD". */
	dateRange: { min: string; max: string };
	onDone: () => void;
};

/** The special session form in the dialog, shaped like SlotForm. Once a dog is booked, held or waiting, only title and note are offered. */
export function SpecialForm({ special, classTypes, instructors, dateRange, onDone }: SpecialFormProps) {
	const showNotice = useAdminNotice();
	const [values, setValues] = useState<SpecialFormValues>(() =>
		special
			? {
					title: special.title,
					note: special.note ?? "",
					classTypeId: special.classType.id,
					instructorId: special.instructor.id,
					date: calendarDateKey(londonDateOf(special.startsAt)),
					startTime: formatLondonTime(special.startsAt),
					durationMinutes: String((special.endsAt.getTime() - special.startsAt.getTime()) / 60_000),
					capacity: String(special.capacity),
				}
			: {
					title: "",
					note: "",
					classTypeId: classTypes[0]?.id ?? "",
					instructorId: instructors[0]?.id ?? "",
					date: "",
					startTime: "09:30",
					durationMinutes: String(classTypes[0]?.durationMinutes ?? ""),
					capacity: String(classTypes[0]?.capacity ?? ""),
				},
	);
	// Read from the prop on every render, so the form follows a booking that lands while it is open.
	const locked = special?.locked ?? false;
	// A removal refused because a dog is in. The dialog stays open and shows it in place of the last save's errors.
	const [removeRefusal, setRemoveRefusal] = useState<string | null>(null);
	const [state, dispatch, pending] = useActionState<SpecialFormResponse | undefined, FormData>(async (previous, formData) => {
		setRemoveRefusal(null);
		const result = !special
			? await createSpecial(previous, formData)
			: locked
				? await updateSpecialText(special.id, previous, formData)
				: await updateSpecial(special.id, previous, formData);
		// In the action, not an effect: closing and the flash happen with the result, in the same transition.
		if (result.ok) {
			showNotice("success", result.message);
			onDone();
		} else if (specialLeftList(result.message)) {
			// The refreshed list no longer has this row, so the message is shown on the page. Close first, so it can take focus.
			onDone();
			showNotice("error", result.message, { focus: true });
		}
		return result;
	}, undefined);
	const alertRef = useRef<HTMLDivElement>(null);
	// Without a class type a special can't be added, so the form says so and can't be submitted. A locked form needs none.
	const noClassTypes = !locked && classTypes.length === 0;
	const submitLabel = special ? (pending ? "Saving…" : "Save") : pending ? "Adding…" : "Add special session";
	const fields = state && !state.ok ? state.fields : undefined;
	const fieldErrors = [
		fields?.title ? { fieldId: "special-title", message: fields.title } : null,
		fields?.note ? { fieldId: "special-note", message: fields.note } : null,
		fields?.classTypeId ? { fieldId: "special-class", message: fields.classTypeId } : null,
		fields?.instructorId ? { fieldId: "special-instructor", message: fields.instructorId } : null,
		fields?.date ? { fieldId: "special-date", message: fields.date } : null,
		fields?.startTime ? { fieldId: "special-time", message: fields.startTime } : null,
		fields?.durationMinutes ? { fieldId: "special-length", message: fields.durationMinutes } : null,
		fields?.capacity ? { fieldId: "special-capacity", message: fields.capacity } : null,
	].filter((entry) => entry !== null);
	// A failure with no field errors (cap, gone, started, booked, server, expired) is shown as an alert instead.
	const failure = state && !state.ok && fieldErrors.length === 0 ? state : null;
	const alertMessage = removeRefusal ?? failure?.message;
	useEffect(() => {
		if (state && !state.ok) alertRef.current?.focus();
	}, [state]);
	useEffect(() => {
		if (removeRefusal) alertRef.current?.focus();
	}, [removeRefusal]);

	function update<K extends keyof SpecialFormValues>(key: K, value: SpecialFormValues[K]) {
		setValues((current) => ({ ...current, [key]: value }));
	}

	// Picking a class brings its own length and capacity; the admin can change both after.
	function chooseClass(classTypeId: string) {
		const classType = classTypes.find((c) => c.id === classTypeId);
		setValues((current) => ({
			...current,
			classTypeId,
			...(classType ? { durationMinutes: String(classType.durationMinutes), capacity: String(classType.capacity) } : {}),
		}));
	}

	return (
		<>
			{!removeRefusal && fieldErrors.length > 0 ? (
				<div className="mb-6">
					<ErrorSummary ref={alertRef} errors={fieldErrors} />
				</div>
			) : alertMessage ? (
				<AlertBanner ref={alertRef} focusable id="special-form-error" tone="error" title={alertMessage} className="mb-6" />
			) : null}
			{/* Not a form action: React resets an action form after every submit, refused ones included, and would show the first class and instructor. */}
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
					id="special-title"
					name="title"
					label="Title"
					required
					maxLength={SPECIAL_TITLE_MAX}
					value={values.title}
					onChange={(event) => update("title", event.target.value)}
					error={fields?.title}
				/>
				<TextArea
					id="special-note"
					name="note"
					label="Note"
					optional
					rows={3}
					value={values.note}
					onChange={(event) => update("note", event.target.value)}
					error={fields?.note}
				/>
				{locked ? (
					<>
						<p className="text-sm text-ink-muted">{SPECIAL_LOCKED_HINT}</p>
						{special ? (
							<Link href={adminSessionPath(special.id)} className="inline-flex min-h-11 items-center text-sm font-semibold">
								Go to the session page
							</Link>
						) : null}
					</>
				) : (
					<>
						<div className="grid gap-5 sm:grid-cols-2">
							<Select
								id="special-class"
								name="classTypeId"
								label="Class"
								value={values.classTypeId}
								onChange={(event) => chooseClass(event.target.value)}
								error={fields?.classTypeId}
							>
								{classTypes.map((classType) => (
									<option key={classType.id} value={classType.id}>
										{classType.name}
									</option>
								))}
							</Select>
							<Select
								id="special-instructor"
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
						<div className="grid gap-5 sm:grid-cols-2">
							<Field
								id="special-date"
								name="date"
								label="Date"
								type="date"
								min={dateRange.min}
								max={dateRange.max}
								required
								value={values.date}
								onChange={(event) => update("date", event.target.value)}
								error={fields?.date}
							/>
							<Field
								id="special-time"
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
							<Field
								id="special-length"
								name="durationMinutes"
								label="Length (minutes)"
								inputMode="numeric"
								required
								value={values.durationMinutes}
								onChange={(event) => update("durationMinutes", event.target.value)}
								error={fields?.durationMinutes}
							/>
							<Field
								id="special-capacity"
								name="capacity"
								label="Capacity"
								inputMode="numeric"
								required
								value={values.capacity}
								onChange={(event) => update("capacity", event.target.value)}
								error={fields?.capacity}
							/>
						</div>
					</>
				)}
				{noClassTypes ? <p className="text-sm text-ink-muted">{SLOT_NO_CLASS_TYPE_MESSAGE}</p> : null}
				<div className="flex flex-wrap items-center gap-3">
					<Button type="submit" pending={pending} disabled={pending || noClassTypes}>
						{submitLabel}
					</Button>
					<Button type="button" variant="quiet" onClick={onDone}>
						Cancel
					</Button>
					{special && !locked ? (
						<RemoveSpecialButton id={special.id} title={special.title} onDone={onDone} onBooked={setRemoveRefusal} />
					) : null}
				</div>
			</form>
		</>
	);
}
