"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";

type DialogProps = { open: boolean; onClose: () => void; title: string; children: ReactNode };

/**
 * A form in a native modal <dialog>, opened and closed by `open`. Escape, a click on the backdrop and close() all end
 * in onClose, so the owner's state follows the dialog. Below sm it is a bottom sheet. Render the form inside only while
 * open, so each opening starts fresh and closed dialogs hold no duplicate field ids. A ConfirmDialog may open inside it;
 * closing that one leaves this one open.
 */
export function Dialog({ open, onClose, title, children }: DialogProps) {
	const dialogRef = useRef<HTMLDialogElement>(null);
	const titleId = useId();
	// Syncs the DOM to the prop. No state is set here.
	useEffect(() => {
		const dialog = dialogRef.current;
		if (!dialog) return;
		if (open && !dialog.open) dialog.showModal();
		if (!open && dialog.open) dialog.close();
	}, [open]);
	return (
		<dialog
			ref={dialogRef}
			aria-labelledby={titleId}
			// React propagates close through the component tree, so a dialog opened inside this one (a ConfirmDialog) would
			// otherwise close this one too when it closes. Only this dialog's own close ends it.
			onClose={(event) => {
				if (event.target === event.currentTarget) onClose();
			}}
			onClick={(event) => {
				if (event.target === event.currentTarget) event.currentTarget.close();
			}}
			// Same surface as ConfirmDialog. Never a display utility on the dialog itself: it would override display: none.
			className="m-auto w-full max-w-lg rounded-xl bg-surface-raised p-0 text-ink shadow-overlay backdrop:bg-ink/45 open:animate-fade max-sm:mb-0 max-sm:max-w-full max-sm:rounded-b-none max-sm:open:animate-sheet"
		>
			<div aria-hidden="true" className="mx-auto mt-2.5 h-1 w-12 rounded-full bg-border-strong sm:hidden" />
			<div className="grid gap-5 p-6">
				<h2 id={titleId} className="text-2xl">
					{title}
				</h2>
				{children}
			</div>
		</dialog>
	);
}
