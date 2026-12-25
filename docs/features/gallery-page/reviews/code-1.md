Reviewer: code
Reviewed commit: aed74955b3c4db03005d080fa6d91ff8d0305386
Scope: full review since c5c854ac83a6d4581c7177854801c3940196fcb6
Blocking: 0
Advisory: 1

# Code review: gallery-page, round 1

## Summary

I reviewed `lib/content/gallery.ts`, `app/gallery/`, the changes to `app/page.tsx`, `app/globals.css`, `lib/site/navigation.ts` and `lib/content/home.ts`, and the new and changed tests. I found no bugs, workarounds or unplanned test changes; the changes to existing tests are the ones the plan lists. The one advisory is the modal open/close wiring that `Lightbox.tsx` repeats from `components/ui/Dialog.tsx`.

## Findings

### [ADVISORY] Modal dialog wiring is copied from the shared Dialog

**File:** `app/gallery/_components/Lightbox.tsx:L34`
**Area:** `app/gallery` and `components/ui`
**Criterion:** DRY
**Impact:** Small to medium: a new hook plus two components, no behaviour change
**Decision:** `none`

The effect that syncs `open` to `showModal()` and `close()` (L34-39) and the backdrop-click handler (L60-62) are the same as in `components/ui/Dialog.tsx` (L17-22 and L32-34). A separate lightbox component is right, as the plan explains, but this behaviour could live in one hook that both use:

```ts
// components/ui/useModalDialog.ts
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

export function closeOnBackdropClick(event: MouseEvent<HTMLDialogElement>) {
	if (event.target === event.currentTarget) event.currentTarget.close();
}
```

## Against the description

- Public `/gallery` page with a grid of 12 photos (five from the home strip and 7 new), readable by every role: met
- Lightbox with larger photo, caption, position, Previous, Next and Close: met
- Home strip has a visible "Gallery" heading and a "See the full gallery" link: met
- Gallery link after Instructors in the signed-out header, drawer and full footer, and not in the owner or admin header: met
- Out of scope items (uploads, per-photo links, swipe, zoom, filters, opening from the home strip) are not built: met
- Captions show in the lightbox only: met
- Opens by click, tap, Enter or Space: met
- Previous, Next and arrow keys wrap at both ends: met
- Close, Escape and backdrop close it, the page stays put and focus returns to the opening photo: met
- Back leaves the page and the address stays `/gallery`: met
- Grid version shows at once, the large file replaces it when loaded, and stays on failure with no spinner or message: met
- Without JavaScript the 12 photos show in the grid: met
- Large files supplied, none loaded until its photo is shown: met
- One typed list holds all 12 in order; the home strip shows the original five from it: met
- Native modal dialog with an accessible name; focus moves in, stays and returns: met
- Each grid photo is a button named from the alt text: met
- A move is announced and focus stays on the button used: met
- Previous, Next and Close are named buttons with a focus ring and 44px targets: met
- Opening animation stops under reduced motion: met
- Whole photo and controls on screen at 375px and on a phone held sideways: met
- Page behind doesn't scroll while the lightbox is open: met
- Static content only, no models, forms, endpoints or third-party scripts: met
- 600x800 and 1200x1600 webp for every photo, the original five keeping their small files: met
- Page head copy, title, description, canonical, Open Graph and noindex: met
- Home strip copy (eyebrow, heading, link): met
- Names, alt text, captions and order match the table: met
- Header doesn't wrap at any width where it shows its links: met
- Accessibility check covers `/gallery` closed and open, desktop and phone: met
- Lighthouse 90+ on `/gallery` except SEO: cannot be checked from the diff; check by hand

## Working well

- Laying the large image over the grid version, keyed by photo name, gives the slow and failed loading behaviour with one boolean and no error state.
- `gallery.test.ts` reads the webp headers, so a missing or wrong-sized photo file fails a unit test.
