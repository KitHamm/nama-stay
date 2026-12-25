"use client";

import Image from "next/image";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { ICON_BUTTON_CLASSES } from "@/components/ui/button-classes";
import { ArrowIcon, BackIcon, CloseIcon } from "@/components/ui/icons";
import type { GalleryPhoto } from "@/lib/content/gallery";

type LightboxProps = {
	/** The photo shown, or null while the lightbox is closed. */
	photo: GalleryPhoto | null;
	/** Its place in the gallery, from 1. */
	position: number;
	count: number;
	/** True once the visitor has moved to another photo since opening: only a move is announced. */
	moved: boolean;
	onMove: (step: 1 | -1) => void;
	onClose: () => void;
};

/**
 * One photo, large, in a native modal <dialog>: the page behind is inert, Tab stays inside, and Escape, Close and a click
 * on the backdrop all end in onClose. The dialog itself is transparent and fills the screen, and the panel inside is the
 * visible surface, so the margin around the panel counts as backdrop. The panel has the screen's height and the photo takes
 * whatever the caption and buttons leave, so the whole photo and every control fit on a phone held either way.
 */
export function Lightbox({ photo, position, count, moved, onMove, onClose }: LightboxProps) {
	const dialogRef = useRef<HTMLDialogElement>(null);
	const positionId = useId();
	const captionId = useId();
	const open = photo !== null;
	// Syncs the DOM to the prop. The content is already rendered, so focus lands on Close, the first control.
	useEffect(() => {
		const dialog = dialogRef.current;
		if (!dialog) return;
		if (open && !dialog.open) dialog.showModal();
		if (!open && dialog.open) dialog.close();
	}, [open]);
	// On the document, not the dialog: after a click on the photo or caption nothing in the dialog has focus, and the arrow
	// keys must still work. With a modifier they belong to the browser (Alt and left arrow is Back).
	useEffect(() => {
		if (!open) return;
		function handleKeyDown(event: KeyboardEvent) {
			if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
			if (event.key === "ArrowLeft") onMove(-1);
			if (event.key === "ArrowRight") onMove(1);
		}
		document.addEventListener("keydown", handleKeyDown);
		return () => document.removeEventListener("keydown", handleKeyDown);
	}, [open, onMove]);
	return (
		<dialog
			ref={dialogRef}
			aria-label="Photo viewer"
			aria-describedby={open ? `${positionId} ${captionId}` : undefined}
			// Read by globals.css, which stops the page behind from scrolling.
			data-locks-scroll=""
			onClose={onClose}
			onClick={(event) => {
				// detail is the click count: the second click of a double-click that opened the lightbox must not close it.
				if (event.target === event.currentTarget && event.detail <= 1) event.currentTarget.close();
			}}
			// Never a display utility on the dialog itself: it would override display: none.
			className="m-0 h-dvh max-h-dvh w-full max-w-full bg-transparent p-3 text-ink backdrop:bg-ink/45 open:animate-fade sm:p-6"
		>
			{photo ? (
				<div className="relative mx-auto flex h-full max-w-5xl flex-col gap-3 overflow-y-auto overscroll-contain rounded-xl bg-surface-raised p-4 shadow-overlay sm:landscape:flex-row sm:landscape:gap-6">
					<div className="flex shrink-0 items-center justify-between gap-3 sm:landscape:absolute sm:landscape:top-4 sm:landscape:right-4 sm:landscape:w-72">
						<p id={positionId} className="text-sm text-ink-muted">
							{position} of {count}
						</p>
						<button type="button" aria-label="Close" onClick={() => dialogRef.current?.close()} className={ICON_BUTTON_CLASSES}>
							<CloseIcon className="size-5.5" />
						</button>
					</div>
					{/* Keyed, so each photo starts from its grid version again. */}
					<LightboxPhoto key={photo.name} photo={photo} />
					<div className="flex shrink-0 flex-col gap-3 sm:landscape:w-72 sm:landscape:pt-14">
						{/* Room for two lines, so the photo doesn't change size between short and long captions. */}
						<p id={captionId} className="min-h-15 font-display text-lg">
							{photo.caption}
						</p>
						<div className="mt-auto flex gap-3">
							<Button variant="secondary" size="sm" className="flex-1" onClick={() => onMove(-1)}>
								<BackIcon className="size-4" />
								Previous
							</Button>
							<Button variant="secondary" size="sm" className="flex-1" onClick={() => onMove(1)}>
								Next
								<ArrowIcon className="size-4" />
							</Button>
						</div>
					</div>
					{/* Inside the dialog, because everything outside a modal dialog is hidden from screen readers. Empty until the
					    first move: the dialog's own description covers opening. */}
					<p aria-live="polite" className="sr-only">
						{moved ? `Photo ${position} of ${count}. ${photo.alt} ${photo.caption}` : ""}
					</p>
				</div>
			) : null}
		</dialog>
	);
}

/**
 * The grid version, enlarged, with the large file over it once that has loaded. If the large file is slow or fails, the
 * grid version simply stays.
 */
function LightboxPhoto({ photo }: { photo: GalleryPhoto }) {
	const [loaded, setLoaded] = useState(false);
	return (
		<div className="relative min-h-40 flex-1">
			<Image src={photo.src} alt={photo.alt} fill loading="eager" className="object-contain" />
			{/* The same photo again, so it is hidden from screen readers. */}
			<Image
				src={photo.largeSrc}
				alt=""
				aria-hidden="true"
				fill
				loading="eager"
				onLoad={() => setLoaded(true)}
				className={`object-contain transition-opacity duration-360 ease-calm ${loaded ? "opacity-100" : "opacity-0"}`}
			/>
		</div>
	);
}
