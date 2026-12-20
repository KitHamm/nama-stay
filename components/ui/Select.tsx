import type { ComponentProps } from "react";
import { ChevronDownIcon, ErrorIcon } from "@/components/ui/icons";

export type SelectProps = Omit<ComponentProps<"select">, "id"> & { id: string; label: string; error?: string };

/**
 * A labelled native select. The native control keeps keyboard and screen reader behaviour; only its look is styled. An
 * `error` marks it invalid and shows the message under it, as Field does.
 */
export function Select({ id, label, error, className, children, ...rest }: SelectProps) {
	return (
		<div className={`grid gap-1.5 ${className ?? ""}`}>
			<label htmlFor={id} className="text-sm font-semibold text-ink">
				{label}
			</label>
			<div className="relative">
				<select
					id={id}
					aria-invalid={error ? true : undefined}
					aria-describedby={error ? `${id}-error` : undefined}
					className="min-h-12 w-full cursor-pointer appearance-none rounded-sm border-2 border-border-strong bg-surface-raised py-2.5 pr-11 pl-3.5 text-base text-ink transition-colors hover:border-ink-muted focus-visible:border-focus aria-invalid:border-danger disabled:cursor-not-allowed disabled:border-border disabled:bg-surface-sunken disabled:text-ink-muted"
					{...rest}
				>
					{children}
				</select>
				<ChevronDownIcon className="pointer-events-none absolute top-1/2 right-3.5 size-4.5 -translate-y-1/2 text-ink" />
			</div>
			{error ? (
				<span id={`${id}-error`} className="flex items-start gap-1.5 text-sm font-medium text-danger">
					<ErrorIcon className="mt-0.5 size-4.5 shrink-0" />
					<span>{error}</span>
				</span>
			) : null}
		</div>
	);
}
