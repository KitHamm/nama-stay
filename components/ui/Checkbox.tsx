import type { ComponentProps, ReactNode } from "react";

export type CheckboxProps = Omit<ComponentProps<"input">, "id" | "type"> & {
	id: string;
	label: ReactNode;
};

/**
 * A labelled checkbox drawn as the design's `.check`: a bordered square that fills with the brand colour and a tick when
 * checked. The label is clickable, and the native input stays in the tree so forms and screen readers see a checkbox.
 */
export function Checkbox({ id, label, ...rest }: CheckboxProps) {
	return (
		<label htmlFor={id} className="flex min-h-11 cursor-pointer items-start gap-3 py-1.5 text-sm font-semibold text-ink">
			<input
				id={id}
				type="checkbox"
				className="mt-0.5 grid size-6 flex-none cursor-pointer appearance-none place-content-center rounded-sm border-2 border-border-strong bg-surface-raised checked:border-brand checked:bg-brand focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-focus disabled:cursor-not-allowed disabled:border-border disabled:bg-surface-sunken after:block after:h-1.5 after:w-3 after:-translate-y-px after:-rotate-45 after:border-b-2 after:border-l-2 after:border-brand-contrast after:opacity-0 after:content-[''] checked:after:opacity-100"
				{...rest}
			/>
			<span>{label}</span>
		</label>
	);
}
