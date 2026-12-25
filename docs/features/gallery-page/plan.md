# Gallery page: plan

## Approach

`/gallery` is a Server Component page (page head plus grid) like Instructors. The grid and lightbox are one small client
component tree, so the 12 photos are in the server's HTML and still show without JavaScript. All 12 photos come from one typed
list, `lib/content/gallery.ts`; the home strip is a filter of the same list.

The lightbox is a native modal `<dialog>` of its own rather than the shared `Dialog`: that one is a form sheet with a visible title
and a fixed narrow width, and the lightbox needs the full screen height so that a whole photo, its caption and the buttons always
fit. It keeps the same surface, backdrop, fade and buttons. The dialog element fills the screen and is transparent; the panel
inside it is the visible surface, so the margin around the panel is the backdrop a visitor can click, on phones too.

The large photo is laid over the grid version and stays invisible until it has loaded. That gives the "enlarged straight
away, sharper once loaded, unchanged on failure" behaviour with no spinner, error state or extra logic. The large `<img>` exists only
while its photo is shown, so nothing large loads with the page.

## Changes at a glance

- Data model: none
- Dependencies: none (`sharp`, already installed with Next, is run once from the shell to make the small files; no code imports it)
- Routes: new page `/gallery`; changed page `/`
- Actions and components: no actions. New `app/gallery/page.tsx`, `app/gallery/_components/PhotoGallery.tsx`,
  `app/gallery/_components/Lightbox.tsx`, `lib/content/gallery.ts`. Changed `app/page.tsx`, `lib/content/home.ts`,
  `lib/site/navigation.ts`, `app/globals.css` (one rule that stops the page scrolling behind the lightbox),
  `docs/engineering-conventions.md`
- Workarounds: none
- Exceptions to the gate: none

## Build order

### 1. Photo files

Files: `public/images/gallery/<name>.webp` (new, 7 files), `public/images/gallery/<name>-large.webp` (12 files, supplied by Kit)

**Check Kit's files first.** From the repo root run:

```bash
node -e '
const sharp = require("sharp");
const names = ["rolled-mats","beagle-stretch","dachshund-mat","paws","greyhound-blanket","entrance","terrier-facing-wall","water-bowls","owner-and-dog","two-dogs-one-mat","poodle-upright","empty-studio"];
(async () => {
	for (const name of names) {
		const file = `public/images/gallery/${name}-large.webp`;
		const m = await sharp(file).metadata().catch(() => null);
		const good = m && m.format === "webp" && m.width === 1200 && m.height === 1600;
		console.log(good ? "ok  " : "BAD ", file, m ? `${m.format} ${m.width}x${m.height}` : "missing or unreadable");
	}
})();'
```

If any line says `BAD`, **stop and ask Kit** for the files listed. Don't resize, crop, rename, generate or download a
replacement, and don't go on to step 2.

When all 12 are `ok`, make the 600x800 files for the seven new photos (the other five keep `public/images/home/gallery-1.webp` to
`gallery-5.webp`, unchanged):

```bash
node -e '
const sharp = require("sharp");
const names = ["dachshund-mat","greyhound-blanket","terrier-facing-wall","water-bowls","two-dogs-one-mat","poodle-upright","empty-studio"];
(async () => {
	for (const name of names) {
		const info = await sharp(`public/images/gallery/${name}-large.webp`).resize(600, 800).webp({ quality: 80 }).toFile(`public/images/gallery/${name}.webp`);
		console.log(name, `${info.width}x${info.height}`, info.size);
	}
})();'
```

Don't save either command as a script file. Commit all the photo files that aren't committed yet.

Done when: `public/images/gallery/` holds 19 files, 12 `-large.webp` at 1200x1600 and 7 at 600x800.

### 2. One list of photos

Files: `lib/content/gallery.ts` (new), `lib/content/home.ts` (change), `app/page.tsx` (change)

`lib/content/gallery.ts`, complete:

```ts
import type { ContentImage } from "@/lib/content/home";

/** `src` is the 600x800 file for grids, `largeSrc` the 1200x1600 one, which only the lightbox loads. */
export type GalleryPhoto = ContentImage & { name: string; largeSrc: string; caption: string; onHome: boolean };

// `homeSrc` marks the five photos on the home strip, whose small files were there before this page.
type PhotoEntry = { name: string; alt: string; caption: string; homeSrc?: string };

// In page order.
const ENTRIES: readonly PhotoEntry[] = [
	{
		name: "rolled-mats",
		alt: "Soft light across a pale floor, a row of rolled mats. Empty, quiet.",
		caption: "Before class. This is as tidy as it gets.",
		homeSrc: "/images/home/gallery-1.webp",
	},
	// ... the other 11
];

export const GALLERY_PHOTOS: readonly GalleryPhoto[] = ENTRIES.map(({ name, alt, caption, homeSrc }) => ({
	name,
	alt,
	caption,
	src: homeSrc ?? `/images/gallery/${name}.webp`,
	largeSrc: `/images/gallery/${name}-large.webp`,
	onHome: homeSrc !== undefined,
}));

export const HOME_GALLERY_PHOTOS: readonly GalleryPhoto[] = GALLERY_PHOTOS.filter((photo) => photo.onHome);
```

Fill in all 12 entries in the order of the table in `description.md`, copying names and captions exactly:

- `beagle-stretch`, `paws`, `entrance` and `owner-and-dog` have `homeSrc` `/images/home/gallery-2.webp` to `gallery-5.webp` in that
  order, and take their alt text word for word from `GALLERY_IMAGES` in `lib/content/home.ts` (keep the curly apostrophe in "dog’s")
- the seven marked (new) have no `homeSrc` and take their alt text from the table

In `lib/content/home.ts` delete `GALLERY_IMAGES`. Keep the `ContentImage` type and everything else.

In `app/page.tsx` import `HOME_GALLERY_PHOTOS` from `@/lib/content/gallery` instead of `GALLERY_IMAGES`, and map over it with
`key={photo.name}`, `src={photo.src}` and `alt={photo.alt}`. Nothing else on the page changes in this step.

Done when: `npm run checks` passes, `GALLERY_IMAGES` appears nowhere in `app` or `lib`, and the home strip shows the same five photos
in the same order.

### 3. The lightbox

Files: `app/gallery/_components/Lightbox.tsx` (new), `app/globals.css` (change)

In `app/globals.css`, at the end of `@layer base`, before the `prefers-reduced-motion` block:

```css
	/* A modal dialog leaves the page behind scrollable. The gallery's lightbox stops that while it is open; the gutter keeps
	   the page from shifting sideways when its scrollbar goes. */
	html:has(dialog[data-locks-scroll][open]) {
		overflow: hidden;
		scrollbar-gutter: stable;
	}
```

`app/gallery/_components/Lightbox.tsx`:

```tsx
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
				if (event.target === event.currentTarget) event.currentTarget.close();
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
```

Layout this gives: upright screens (and any under 640px wide) stack position and Close, photo, caption, buttons. From 640px wide in
landscape (a phone held sideways, a laptop) the photo fills the left and a 288px column on the right holds the rest.

Reduced motion needs nothing here: `globals.css` already stops every animation and transition.

Done when: `npm run checks` passes. (Nothing renders it until step 4.)

### 4. The gallery page

Files: `app/gallery/_components/PhotoGallery.tsx` (new), `app/gallery/page.tsx` (new), `docs/engineering-conventions.md` (change)

`app/gallery/_components/PhotoGallery.tsx`:

```tsx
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
							className="block w-full cursor-pointer rounded-lg transition-shadow duration-360 ease-calm hover:shadow-raised"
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
```

`app/gallery/page.tsx`: a synchronous Server Component, `export default function GalleryPage()`, following
`app/instructors/page.tsx`:

- `export const metadata = pageMetadata({ title: "Gallery", description: "Photographs from ordinary classes at Nama-Stay, a fictional yoga studio for dogs. Nobody was asked to pose.", path: "/gallery" })`
  (canonical address and Open Graph come from `pageMetadata`; noindex comes from the root layout)
- `<PageHeader eyebrow="Gallery" title="The studio, mostly still" lead="Photographs from ordinary classes. Nobody was asked to pose. Several did." />`
- then `<div className="mx-auto w-full max-w-6xl px-5 pb-16"><PhotoGallery photos={GALLERY_PHOTOS} /></div>`

At the end of `docs/engineering-conventions.md` add:

```markdown
- **Gallery photos:** listed once, in `lib/content/gallery.ts`, for the gallery page and the home strip. Each has a 600x800 webp for
  grids and a 1200x1600 `public/images/gallery/<name>-large.webp`, which loads only in the lightbox. The optimizer is off, so
  make both files by hand.
```

Done when: `npm run checks` passes; `/gallery` shows 12 photos; a photo opens, moves both ways past the ends with the buttons and
the arrow keys, and closes by Close, Escape and the margin around the panel, with focus back on the photo that opened it.

### 5. Links and the home strip's heading

Files: `lib/site/navigation.ts` (change), `app/page.tsx` (change)

In `lib/site/navigation.ts` add `const GALLERY: NavLink = { label: "Gallery", href: "/gallery" };` after `INSTRUCTORS`, and put `GALLERY`
straight after `INSTRUCTORS` in `GUEST_NAV` and `FOOTER_STUDIO_LINKS`. Leave `OWNER_NAV` and `ADMIN_NAV` alone. The header, drawer
and footer read these lists, so no component changes.

In `app/page.tsx`, in the gallery section, replace the `sr-only` `<h2>` with the same head as the Classes section above it:

```tsx
<div className="mb-8 flex flex-wrap items-end justify-between gap-3">
	<div>
		<Eyebrow>Gallery</Eyebrow>
		<h2 id="gallery-title" className="mt-2 text-2xl sm:text-3xl">
			The studio, mostly still
		</h2>
	</div>
	<ButtonLink href="/gallery" variant="quiet">
		See the full gallery <ArrowIcon className="size-4.5" />
	</ButtonLink>
</div>
```

The list below it stays as it is. This differs from the design, which hides the heading, as agreed in the description.

Existing unit tests that say Gallery is unbuilt fail after this step. That is expected: leave them for the test writer.

Done when: `npm run checks` passes; Gallery follows Instructors in the signed-out header, the drawer and the full footer, and is in
neither the owner's nor the admin's header; the signed-out header stays on one line at 1024px wide; the home strip links to the page.

## Behaviour the tests must cover

- **Content:** 12 photos in the description's order with its names, alt text and captions; names unique; both files of every photo
  exist in `public`; the home strip is the original five, in their original order, with their original files.
- **Page:** the page head's copy, one h1, 12 buttons each named with its photo's alt text, and no captions in the grid.
- **Metadata:** title, own description, canonical `/gallery`, Open Graph.
- **Lightbox:** opening shows the photo, its caption and "3 of 12" for the third; Next and Previous, and the right and left arrow keys,
  move one photo and wrap at both ends; arrow keys with Alt, Ctrl, Meta or Shift do nothing, and do nothing while it is closed.
- **Closing:** Close, Escape and a click on the backdrop close it; a click on the panel, photo or caption doesn't. Focus returns to the
  photo that opened it, also after moving to others.
- **Loading:** no `-large` file is in the page until a photo opens, then only the one shown; the grid version is there at once; the
  large one becomes visible on load and stays hidden if it never loads or fails, with no message.
- **Accessibility:** the dialog has a name; focus moves into it and stays in it; focus stays on Next or Previous after using it; a move
  puts the position and photo in the live region, and opening leaves the region empty.
- **In a real browser** (`__tests__/a11y/`): no violations on `/gallery` closed and open, desktop and phone; whole photo, caption
  and all three buttons inside the viewport at 375x812 and at 667x375; the page behind doesn't scroll while the lightbox is open and
  is at the same place after; buttons at least 44px; the signed-out header on one line at 1024px.
- **Links:** Gallery straight after Instructors in the signed-out nav and the footer's Studio column, not in the owner or admin nav; the
  home strip's eyebrow, heading and link.

Existing tests to change, because they say the gallery isn't built or list the links without it:

- `__tests__/unit/lib/site/navigation.test.ts`: the guest labels, the footer Studio column, and `gallery` in the "unbuilt page" test,
  which now applies to the owner and admin only
- `__tests__/unit/components/SiteHeader.test.tsx`: the guest links, and `gallery` in the "unbuilt page" test for a signed-out visitor
- `__tests__/a11y/public-pages.spec.ts`: add `/gallery` to `PAGES`

## Out of scope

- Photo uploads, links to a single photo, swipe, zoom, slideshow, download, share, filters and albums.
- Opening the lightbox from the home strip.
- A Gallery link in the owner or admin header.

## Assumptions

- Kit's large files are used exactly as supplied, without recompressing them.
- The grid is 2 across on a phone, 3 from 640px and 4 from 1024px.
- A screen under 640px wide held sideways (the smallest old phones) keeps the stacked layout and may need to scroll the panel.
- The announcement after a move also reads the caption, as sighted visitors see it.
