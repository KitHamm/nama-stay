"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import { Lightbox } from "@/app/gallery/_components/Lightbox";
import type { GalleryPhoto } from "@/lib/content/gallery";
import { GALLERY_IMAGE_SIZE } from "@/lib/content/image-sizes";

type View = { index: number; moved: boolean };

// The top row at the widest layout: on screen when the page opens, so not lazy.
const EAGER_COUNT = 4;

/** The photo grid and its lightbox. The grid is in the server's HTML, so the photos show without JavaScript. */
export function PhotoGallery({ photos }: { photos: readonly GalleryPhoto[] }) {
	const [view, setView] = useState<View | null>(null);
	const openerRef = useRef<HTMLButtonElement>(null);
	// Past the last photo comes the first, and before the first the last.
	function move(step: 1 | -1) {
		setView((current) => (current ? { index: (current.index + step + photos.length) % photos.length, moved: true } : null));
	}
	function close() {
		setView(null);
		// Set by hand because Safari doesn't focus a button on click, so the dialog has nothing to give focus back to.
		openerRef.current?.focus({ preventScroll: true });
	}
	return (
		<>
			<ul aria-label="Studio photos" className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
				{photos.map((photo, index) => (
					<li key={photo.name}>
						<button
							type="button"
							aria-haspopup="dialog"
							onClick={(event) => {
								openerRef.current = event.currentTarget;
								setView({ index, moved: false });
							}}
							className="block w-full cursor-pointer rounded-lg transition duration-360 ease-calm hover:-translate-y-0.5 hover:shadow-raised"
						>
							<span className="sr-only">View larger: </span>
							<Image
								src={photo.src}
								alt={photo.alt}
								{...GALLERY_IMAGE_SIZE}
								loading={index < EAGER_COUNT ? "eager" : "lazy"}
								fetchPriority={index === 0 ? "high" : undefined}
								className="aspect-3/4 h-auto w-full rounded-lg border border-border object-cover"
							/>
						</button>
					</li>
				))}
			</ul>
			<Lightbox
				photo={view ? photos[view.index] : null}
				position={view ? view.index + 1 : 0}
				count={photos.length}
				moved={view?.moved ?? false}
				onMove={move}
				onClose={close}
			/>
		</>
	);
}
