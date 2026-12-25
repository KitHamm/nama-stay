Reviewer: ui
Reviewed commit: aed74955b3c4db03005d080fa6d91ff8d0305386
Scope: full review since c5c854ac83a6d4581c7177854801c3940196fcb6
Blocking: 0
Advisory: 3

# UI design review: gallery page, round 1

## Summary

Reviewed the gallery page (`app/gallery/page.tsx`), its photo grid and lightbox (`app/gallery/_components/PhotoGallery.tsx`, `Lightbox.tsx`), the home strip in `app/page.tsx`, the navigation entries in `lib/site/navigation.ts` and the scroll-lock rule in `app/globals.css`, against `description.md` (UI and content, Design) and the shared kit. The page is built from the existing pieces: `PageHeader`, the Classes section head pattern on Home, `ButtonLink variant="quiet"`, `ICON_BUTTON_CLASSES`, and the `Dialog` surface and backdrop. The finding that matters most is that the photo tiles lift less than the class cards they sit beside, which is a taste call for Kit rather than a breach. No screens are named under Design, so there is no screen to match, and the built layout follows the description's stated references. I did not render the pages; the checks are from the code.

## Findings

### [ADVISORY] Photo tiles hover differently from the class cards

**File:** `app/gallery/_components/PhotoGallery.tsx:39`
**Area:** `apps/web` (public site)
**Criterion:** UI consistency
**Impact:** Tiny: one line, no behaviour change
**Decision:** Kit: lift the photo tiles like the class cards, or keep the shadow-only hover.

The tile button hovers with `hover:shadow-raised` alone. `ClassCard` (`app/_components/ClassCard.tsx:13`) gives the same kind of raised card `hover:-translate-y-0.5 hover:shadow-raised`. Two clickable card-like surfaces on the public site then respond in two ways. Either add `hover:-translate-y-0.5` to the button and match the card, or keep the current shadow-only hover and accept the difference. The state is otherwise complete: `cursor-pointer` when enabled, and focus-visible comes from the global rule in `app/globals.css`.

**Suggested fix:**

```tsx
// before
className="block w-full cursor-pointer rounded-lg transition-shadow duration-360 ease-calm hover:shadow-raised"
// after (if Kit wants the card lift)
className="block w-full cursor-pointer rounded-lg transition duration-360 ease-calm hover:-translate-y-0.5 hover:shadow-raised"
```

### [ADVISORY] Lightbox on phones is a full-screen page, so the dialog backdrop barely shows

**File:** `app/gallery/_components/Lightbox.tsx:64`
**Area:** `apps/web` (public site)
**Criterion:** UI consistency
**Impact:** Small: one file, no new dependency
**Decision:** Kit: confirm the full-screen viewer on phones, or make the lightbox use the bottom-sheet pattern of the existing dialogs.

The description says the lightbox takes its surface, backdrop and buttons from the existing dialogs. `Dialog.tsx:36` and `ConfirmDialog.tsx:71` give a raised, rounded, floating panel, and below `sm` they become a bottom sheet with a drag handle (`max-sm:` classes). The lightbox instead fills the viewport with `p-3` on the dialog and `h-dvh`, so on a phone the `backdrop:bg-ink/45` shows only as a 12px margin and the photo viewer reads as a page, not an overlay. The panel's rounded corners and `shadow-overlay` do match the dialogs on wide screens. The full-screen layout is deliberate (the code comment explains it fits the photo and the controls on a phone held either way), so this is a question of which pattern Kit wants. If the full-screen viewer stays, it is worth stating in the description's Design section as a difference, so the next review does not raise it again.

**Suggested fix:**

```tsx
// before (only if Kit prefers the sheet on phones)
className="m-0 h-dvh max-h-dvh w-full max-w-full bg-transparent p-3 ..."
// after
className="m-auto ... max-sm:mb-0 max-sm:max-w-full max-sm:rounded-b-none max-sm:open:animate-sheet ..."
```

### [ADVISORY] Desktop header bar with six guest links is not yet checked at the lg breakpoint

**File:** `components/SiteHeader.tsx:55` (and `lib/site/navigation.ts:14`)
**Area:** `apps/web` (public site)
**Criterion:** UI consistency
**Impact:** Tiny: one check, no change unless it wraps
**Decision:** none

`GUEST_NAV` and `FOOTER_STUDIO_LINKS` now have six entries, with Gallery between Instructors and FAQ. The desktop bar (`hidden items-center gap-2 lg:flex`) puts the logo, all six links and the sign-in control on one row from 1024px up. The width is close to the limit and I could not confirm from the code that the row holds without wrapping or crowding. Owner and admin navigation already carry a similar number of links, so this may be fine. Check the guest header at 1024px and just above it, and if it crowds, shorten the gap or the label before adding anything.

**Suggested fix:**

```tsx
// Check only: render the guest header at 1024px and 1280px wide, and confirm the links sit on one line.
```

## Working well

- The gallery page reuses `PageHeader` with the eyebrow, title and lead from the description, and the grid wrapper uses the same `max-w-6xl px-5 pb-16` as the Instructors page, so the page rhythm matches.
- The home strip head copies the Classes section head exactly (`mb-8 flex flex-wrap items-end justify-between gap-3`, `Eyebrow`, `mt-2 text-2xl sm:text-3xl`, quiet `ButtonLink` with `ArrowIcon`), so the two home sections read as one system, and the design's hidden heading is shown as the description asks.
- The lightbox close control uses the shared `ICON_BUTTON_CLASSES` and the Previous and Next controls use the shared `Button`, so the controls and their states come from the kit rather than one-off styles, and the caption and "position of count" use the existing text colours.
