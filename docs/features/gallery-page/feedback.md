# Feedback

## Round 1 (2026-12-25, advisory sweep at aed74955b3c4)
- [x] 1. In `app/gallery/_components/Lightbox.tsx:L60`, as `reviews/ux-1.md` suggests (advisory: Visitor opens a photo: a double-click near the grid's outer edge opens the lightbox and closes it at once)
- [-] 2. In `components/SiteHeader.tsx:55` (and `lib/site/navigation.ts:14`), as `reviews/ui-1.md` suggests (advisory: Desktop header bar with six guest links is not yet checked at the lg breakpoint)

## Round 2 (2026-12-25)
- [x] 3. Modal dialog wiring is copied from the shared Dialog: move the `open` effect (`showModal()`/`close()`) and the backdrop-click handler shared by `app/gallery/_components/Lightbox.tsx` and `components/ui/Dialog.tsx` into one hook and helper in `components/ui/useModalDialog.ts` that both use, with no behaviour change (the lightbox still ignores the later clicks of a multi-click, and `Dialog` behaves as before) (advisory finding 1)
- [x] 4. Photo tiles hover differently from the class cards: give the tiles in `app/gallery/_components/PhotoGallery.tsx` the same lift on hover (`hover:-translate-y-0.5` with the shadow, eased) (advisory finding 2)
