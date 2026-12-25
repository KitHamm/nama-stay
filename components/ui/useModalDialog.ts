import { useEffect, useRef, type MouseEvent } from "react";

/**
 * The wiring every native modal <dialog> here shares. Returns the ref for the <dialog>, and syncs its open state to
 * `open` with showModal() and close(). No state is set here, so the owner's state only moves on the dialog's close event.
 */
export function useModalDialog(open: boolean) {
	const dialogRef = useRef<HTMLDialogElement>(null);
	useEffect(() => {
		const dialog = dialogRef.current;
		if (!dialog) return;
		if (open && !dialog.open) dialog.showModal();
		if (!open && dialog.open) dialog.close();
	}, [open]);
	return dialogRef;
}

/** Closes the dialog when the click landed on its backdrop: the dialog element itself, not anything inside its panel. */
export function closeOnBackdropClick(event: MouseEvent<HTMLDialogElement>) {
	if (event.target === event.currentTarget) event.currentTarget.close();
}
