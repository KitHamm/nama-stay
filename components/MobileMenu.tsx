"use client";

import Image from "next/image";
import Link from "next/link";
import { type MouseEvent, type ReactNode, useEffect, useRef } from "react";
import { CloseIcon, MenuIcon } from "@/components/ui/icons";
import { ICON_BUTTON_CLASSES } from "@/components/ui/button-classes";

type MobileMenuProps = { children: ReactNode; wide?: boolean };

/**
 * The drawer below lg: a native modal <dialog>, so the page behind is inert, Tab stays inside and Escape closes it.
 * Focus goes back to the menu button on close. With `wide`, the button and drawer stay available above lg too: a signed-in
 * visitor's account actions live only here.
 */
export function MobileMenu({ children, wide = false }: MobileMenuProps) {
	const dialogRef = useRef<HTMLDialogElement>(null);
	const buttonRef = useRef<HTMLButtonElement>(null);
	// Above lg the bar replaces the drawer; an open drawer closes so the page is not left inert behind it.
	useEffect(() => {
		if (wide) return;
		const query = window.matchMedia("(min-width: 64rem)");
		function closeWhenWide() {
			if (query.matches) dialogRef.current?.close();
		}
		query.addEventListener("change", closeWhenWide);
		return () => query.removeEventListener("change", closeWhenWide);
	}, [wide]);
	// A click on the backdrop lands on the dialog itself; a click on a link inside navigates, and the drawer must not stay
	// open over the next page (the layout, and this component, persist across navigation).
	function handleClick(event: MouseEvent<HTMLDialogElement>) {
		const onLink = event.target instanceof Element && event.target.closest("a") !== null;
		if (event.target === event.currentTarget || onLink) event.currentTarget.close();
	}
	return (
		<>
			<button
				ref={buttonRef}
				type="button"
				aria-label="Open menu"
				aria-haspopup="dialog"
				onClick={() => dialogRef.current?.showModal()}
				className={`${ICON_BUTTON_CLASSES} ${wide ? "" : "lg:hidden"}`}
			>
				<MenuIcon className="size-5.5" />
			</button>
			{/* Never put a display utility on the dialog itself: it would override the browser's display: none when closed. */}
			<dialog
				ref={dialogRef}
				aria-label="Menu"
				onClick={handleClick}
				onClose={() => buttonRef.current?.focus()}
				className="m-0 h-dvh max-h-dvh w-full max-w-84 bg-surface p-0 text-ink shadow-overlay backdrop:bg-ink/45 open:animate-drawer"
			>
				<div className="flex h-full flex-col">
					<div className="flex items-center justify-between border-b border-border py-3 pr-4 pl-5">
						<Link href="/">
							<Image src="/brand/nama-stay-lockup.svg" alt="Nama-Stay, home" width={151} height={32} />
						</Link>
						<button
							type="button"
							aria-label="Close menu"
							autoFocus
							onClick={() => dialogRef.current?.close()}
							className={ICON_BUTTON_CLASSES}
						>
							<CloseIcon className="size-5.5" />
						</button>
					</div>
					{children}
				</div>
			</dialog>
		</>
	);
}
