import type { ComponentProps, MouseEvent } from "react";
import { buttonClasses, type ButtonStyle } from "@/components/ui/button-classes";

export type ButtonProps = ComponentProps<"button"> & ButtonStyle & { pending?: boolean };

/** A button. While `pending` it is disabled and marked busy; the caller changes the label. */
export function Button({ variant, size, block, className, pending, disabled, type, onClick, ...rest }: ButtonProps) {
	// aria-disabled keeps the control focusable (a control that stays visible but can't be used), so it must not act on a click either: a submit
	// button would otherwise still submit its form, and a handler would still run.
	const ariaDisabled = rest["aria-disabled"] === true || rest["aria-disabled"] === "true";
	return (
		<button
			type={type ?? "button"}
			disabled={disabled || pending}
			aria-busy={pending || undefined}
			className={buttonClasses({ variant, size, block, className })}
			{...rest}
			onClick={ariaDisabled ? preventClick : onClick}
		/>
	);
}

function preventClick(event: MouseEvent<HTMLButtonElement>) {
	event.preventDefault();
}
