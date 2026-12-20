import type { ComponentProps } from "react";
import { ErrorIcon } from "@/components/ui/icons";

export type FieldProps = Omit<ComponentProps<"input">, "id"> & {
	id: string;
	label: string;
	hint?: string;
	error?: string;
	required?: boolean;
};

/** A labelled text input. Forms use noValidate and the server validates, so `required` is only announced, not enforced. */
export function Field({ id, label, hint, error, required, ...rest }: FieldProps) {
	// Only the ids that exist are referenced, so screen readers never point at a missing element.
	const describedBy = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(" ") || undefined;
	return (
		<div className="grid gap-1.5">
			<label htmlFor={id} className="text-sm font-semibold text-ink">
				{label}
			</label>
			{hint ? (
				<span id={`${id}-hint`} className="text-sm text-ink-muted">
					{hint}
				</span>
			) : null}
			<input
				id={id}
				aria-required={required || undefined}
				aria-invalid={error ? true : undefined}
				aria-describedby={describedBy}
				className="min-h-12 w-full rounded-sm border-2 border-border-strong bg-surface-raised px-3.5 py-2.5 text-base text-ink transition-colors placeholder:text-ink-muted hover:border-ink-muted focus-visible:border-focus aria-invalid:border-danger disabled:cursor-not-allowed disabled:border-border disabled:bg-surface-sunken disabled:text-ink-muted"
				{...rest}
			/>
			{error ? (
				<span id={`${id}-error`} className="flex items-start gap-1.5 text-sm font-medium text-danger">
					<ErrorIcon className="mt-0.5 size-4.5 shrink-0" />
					<span>{error}</span>
				</span>
			) : null}
		</div>
	);
}
