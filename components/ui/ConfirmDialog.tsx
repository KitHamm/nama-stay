"use client";

import { useId, useRef, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import type { ButtonSize, ButtonVariant } from "@/components/ui/button-classes";

type ConfirmDialogProps = {
	triggerLabel: string;
	triggerVariant?: ButtonVariant;
	triggerSize?: ButtonSize;
	/** Screen-reader context after the label, for a trigger repeated per row. */
	triggerContext?: string;
	triggerClassName?: string;
	/** Busy state for the trigger while the confirmed action runs. */
	triggerPending?: boolean;
	title: string;
	/** The body text. */
	children: ReactNode;
	confirmLabel: string;
	cancelLabel: string;
	onConfirm: () => void;
};

/**
 * A confirmation in a native modal <dialog>: the page behind is inert, Tab stays inside, and Escape or a click on the
 * backdrop cancels. Focus starts on the cancel button (first in the DOM) and goes back to the trigger on close. Below sm
 * it is a bottom sheet with the buttons stacked, cancel below.
 */
export function ConfirmDialog({
	triggerLabel,
	triggerVariant = "secondary",
	triggerSize,
	triggerContext,
	triggerClassName,
	triggerPending,
	title,
	children,
	confirmLabel,
	cancelLabel,
	onConfirm,
}: ConfirmDialogProps) {
	const dialogRef = useRef<HTMLDialogElement>(null);
	const triggerRef = useRef<HTMLButtonElement>(null);
	const titleId = useId();
	function confirm() {
		dialogRef.current?.close();
		onConfirm();
	}
	return (
		<>
			<Button
				ref={triggerRef}
				variant={triggerVariant}
				size={triggerSize}
				className={triggerClassName}
				pending={triggerPending}
				aria-haspopup="dialog"
				onClick={() => dialogRef.current?.showModal()}
			>
				{triggerLabel}
				{triggerContext ? <span className="sr-only"> {triggerContext}</span> : null}
			</Button>
			{/* Never put a display utility on the dialog itself: it would override the browser's display: none when closed. */}
			<dialog
				ref={dialogRef}
				aria-labelledby={titleId}
				onClick={(event) => {
					if (event.target === event.currentTarget) event.currentTarget.close();
				}}
				onClose={() => triggerRef.current?.focus()}
				className="m-auto w-full max-w-lg rounded-xl bg-surface-raised p-0 text-ink shadow-overlay backdrop:bg-ink/45 open:animate-fade max-sm:mb-0 max-sm:max-w-full max-sm:rounded-b-none max-sm:open:animate-sheet"
			>
				<div aria-hidden="true" className="mx-auto mt-2.5 h-1 w-12 rounded-full bg-border-strong sm:hidden" />
				<div className="grid gap-4 p-6">
					<h2 id={titleId} className="text-2xl">
						{title}
					</h2>
					<p>{children}</p>
				</div>
				<div className="flex flex-wrap justify-end gap-3 px-6 pb-6 max-sm:flex-col-reverse">
					<Button variant="secondary" className="max-sm:w-full" onClick={() => dialogRef.current?.close()}>
						{cancelLabel}
					</Button>
					<Button variant="danger" className="max-sm:w-full" onClick={confirm}>
						{confirmLabel}
					</Button>
				</div>
			</dialog>
		</>
	);
}
