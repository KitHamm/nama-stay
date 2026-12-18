import Link from "next/link";
import type { ComponentProps } from "react";
import { buttonClasses, type ButtonStyle } from "@/components/ui/button-classes";

export type ButtonLinkProps = ComponentProps<typeof Link> & ButtonStyle;

/** A link styled as a button, for navigation that should look like an action. */
export function ButtonLink({ variant, size, block, className, ...rest }: ButtonLinkProps) {
	return <Link className={buttonClasses({ variant, size, block, className })} {...rest} />;
}
