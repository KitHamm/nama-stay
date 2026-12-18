import type { ComponentProps } from "react";
import { buttonClasses, type ButtonStyle } from "@/components/ui/button-classes";

export type ButtonProps = ComponentProps<"button"> & ButtonStyle & { pending?: boolean };

/** A button. While `pending` it is disabled and marked busy; the caller changes the label. */
export function Button({ variant, size, block, className, pending, disabled, type, ...rest }: ButtonProps) {
	return (
		<button
			type={type ?? "button"}
			disabled={disabled || pending}
			aria-busy={pending || undefined}
			className={buttonClasses({ variant, size, block, className })}
			{...rest}
		/>
	);
}
