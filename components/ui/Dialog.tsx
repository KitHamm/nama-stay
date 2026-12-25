"use client";

import { useId, type ReactNode } from "react";
import { closeOnBackdropClick, useModalDialog } from "@/components/ui/useModalDialog";

type DialogProps = { open: boolean; onClose: () => void; title: string; children: ReactNode };

/**
 * A form in a native modal <dialog>, opened and closed by `open`. Escape, a click on the backdrop and close() all end
 * in onClose, so the owner's state follows the dialog. Below sm it is a bottom sheet. Render the form inside only while
 * open, so each opening starts fresh and closed dialogs hold no duplicate field ids. A ConfirmDialog may open inside it;
 * closing that one leaves this one open.
 */
export function Dialog({ open, onClose, title, children }: DialogProps) {
	const dialogRef = useModalDialog(open);
	const titleId = useId();
	return (
		<dialog
			ref={dialogRef}
			aria-labelledby={titleId}
			// React propagates close through the component tree, so a dialog opened inside this one (a ConfirmDialog) would
			// otherwise close this one too when it closes. Only this dialog's own close ends it.
			onClose={(event) => {
				if (event.target === event.currentTarget) onClose();
			}}
			onClick={closeOnBackdropClick}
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
