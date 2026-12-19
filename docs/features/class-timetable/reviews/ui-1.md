Reviewer: ui
Reviewed commit: e031e2164d1b06a5fcc1e0cd0ecfe18c65b13fce
Scope: full review since c062657b5c97f31c4183824914ef608dc56f013c
Blocking: 0
Advisory: 1

# UI review: class-timetable, round 1

## Summary

Reviewed the new `/timetable` route (`page.tsx`, `layout.tsx`, `loading.tsx`, `SessionCard`, `ClassFilter`), the new kit pieces (`Select`, `EmptyState`, `Badge` tones, `CalendarIcon` and `ChevronDownIcon`) and the link changes on Home, Classes and 404. The feature uses theme tokens throughout, with no hex values or inline styles. It reuses `PageHeader`, `Badge`, `Button`, `ButtonLink` and the focus-visible outline in `globals.css`. The layout keeps the header, filter and key above the loading boundary, and the skeleton matches the week grid. I found nothing blocking.

## Findings

### [ADVISORY] Empty-state and skeleton sizes are hand-tuned

**File:** `app/timetable/loading.tsx:13`
**Area:** `app/timetable` (public site)
**Criterion:** UI consistency
**Impact:** Tiny: a few class values

The skeleton uses `h-6.5`, `h-24` and `h-18` to approximate the real heading and card heights. When the card content changes, for example when class-booking adds a Book button, the skeleton will drift and the page will shift as the week loads. When class-booking lands, check the skeleton card heights against `SessionCard`, or move to a shared skeleton-block helper if other loading screens need one.

## Working well

- The sunken card style for full sessions, the `Badge` tones and the `SPOTS_TONE` map are shared by the cards and the key in the layout, so the legend can't drift from the cards.
- `Select` is a kit component. It has hover, focus-visible and disabled states and `cursor-pointer` or `cursor-not-allowed`. The native control stays accessible and works without JS.
- The week grid goes from one column to two (`md:max-lg`) to seven (`lg`), with `min-w-0` guards, so it holds at 375px and on wide screens.
