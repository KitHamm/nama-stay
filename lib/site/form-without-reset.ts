import type { SyntheticEvent } from "react";

/**
 * Props for a `<form>` that keeps what was entered when a save is refused. React resets an action form after every submit, which
 * puts selects, checkboxes and radios back to how they started even when they are controlled, so the reset is cancelled.
 *
 * Keep the function `action`, not `onSubmit`: React holds a submit made before the page is ready and runs the action later. With
 * only `onSubmit`, the browser would send the fields in the URL and reload.
 */
export function formWithoutReset(send: (formData: FormData) => void) {
	return {
		action: send,
		onReset: (event: SyntheticEvent<HTMLFormElement>) => event.preventDefault(),
	};
}
