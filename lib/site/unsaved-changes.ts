import { useEffect } from "react";

/**
 * Whether a click on the page is a plain left click on a same-site link that leaves this page, the only clicks the
 * guard asks about. Modified clicks and `target="_blank"` open a new tab, downloads don't navigate, other origins
 * fire `beforeunload` instead, and a link to this page (the error summary's `#dog-name` links) doesn't leave it.
 */
export function isLeavingLinkClick(event: MouseEvent, currentHref: string): boolean {
	if (event.defaultPrevented || event.button !== 0) return false;
	if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
	const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
	if (!(anchor instanceof HTMLAnchorElement)) return false;
	if ((anchor.target && anchor.target !== "_self") || anchor.hasAttribute("download")) return false;
	const destination = new URL(anchor.href, currentHref);
	const current = new URL(currentHref);
	if (destination.origin !== current.origin) return false;
	return destination.pathname !== current.pathname || destination.search !== current.search;
}

/**
 * While `dirty`, asks before a link, a reload or a closed tab discards what the visitor typed. The browser's back
 * button inside the app and Server Action buttons (sign out, switch role) aren't covered: the App Router can't cancel
 * either.
 */
export function useUnsavedChangesGuard(dirty: boolean, message: string) {
	useEffect(() => {
		if (!dirty) return;
		// Set once the visitor agrees to leave by a link, so a link that loads a full page doesn't ask a second time.
		let leaving = false;
		function warnBeforeUnload(event: BeforeUnloadEvent) {
			if (leaving) return;
			event.preventDefault();
			// Older browsers show the prompt only when returnValue is set as well.
			event.returnValue = "";
		}
		function confirmLeavingLink(event: MouseEvent) {
			if (!isLeavingLinkClick(event, window.location.href)) return;
			if (window.confirm(message)) {
				leaving = true;
				return;
			}
			event.preventDefault();
		}
		window.addEventListener("beforeunload", warnBeforeUnload);
		document.addEventListener("click", confirmLeavingLink, { capture: true });
		return () => {
			window.removeEventListener("beforeunload", warnBeforeUnload);
			document.removeEventListener("click", confirmLeavingLink, { capture: true });
		};
	}, [dirty, message]);
}
