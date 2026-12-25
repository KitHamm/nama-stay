Reviewer: ui
Reviewed commit: 849858b90760b860205f1f0b24b58b295ddb425d
Scope: full review since 0a001961ae9e1b515334cded0aa320026e63457d
Blocking: 0
Advisory: 2

# UI design review: special sessions, round 1

## Summary

I reviewed the special sessions UI against the existing timetable cards, the Weekly schedule tab and its dialog form, and the
admin week and session pages. The design has no screens, so the check is against the plan's build steps 7 to 10. The built
screens follow them closely: the Special badge, the Special sessions section on `app/timetable/page.tsx`, the booking summary, the
admin session header, and the Special sessions tab (`app/admin/classes/_components/SpecialsPanel.tsx`, `SpecialEditor.tsx`,
`SpecialForm.tsx`, `RemoveSpecialButton.tsx`) reuse the kit and the sibling patterns in `SchedulePanel`, `SlotEditor`, `SlotForm`
and `RemoveSlotButton`. Nothing I found breaks the design. The two advisories are small polish points.

## Findings

### [ADVISORY] Special sessions heading on the timetable has no rule under it

**File:** `app/timetable/page.tsx:46`
**Area:** `app` (public site, timetable)
**Criterion:** UI consistency
**Impact:** Tiny: one class string, no behaviour change

The section heading "Special sessions" is an `h2` with `mb-3.5 text-xl`. The day headings just below it (around line 67 of the
same file) use `mb-3.5 ... border-b border-border pb-2 text-xl`. Two `h2` section heads on one page are styled differently, and
the specials one reads as lighter than the day heads. Plan step 7 does not ask for the difference. If the difference is not
deliberate, give the specials heading the same `border-b border-border pb-2` as the day headings so the page has one heading
treatment. If it is deliberate (the specials sit above the week as a separate group), leave it and ignore this.

**Suggested fix:**

```tsx
// before
<h2 id="special-sessions" className="mb-3.5 text-xl">
// after
<h2 id="special-sessions" className="mb-3.5 border-b border-border pb-2 text-xl">
```

### [ADVISORY] Specials grid and week grid use different column rules at the same breakpoint

**File:** `app/timetable/page.tsx:52` and `app/timetable/page.tsx:87`
**Area:** `app` (public site, timetable)
**Criterion:** UI consistency
**Impact:** Small: one file, needs a visual check at `xl`

The Special sessions section uses `md:grid-cols-2 xl:grid-cols-3`, so at `xl` its cards are a third of the width of the content.
The week's day cards use `md:max-xl:grid-cols-2` inside a seven-column layout at `xl`, so the same card is about a seventh of the
width there. Both are valid, and the specials section is a separate group, so this is not a defect. It is worth a look at
`xl` on a wide screen to confirm the three-up specials cards do not look wider or heavier than the week's cards. If they do, use
`md:grid-cols-2` only, which matches the week's tablet layout.

## Working well

- The admin Special sessions tab mirrors `SchedulePanel` and `SlotEditor` closely: same heading row, same Add button with
  `PlusIcon`, same Edit trigger with screen reader text, same Remove placement with `triggerClassName="ms-auto"`, and the same
  `flex flex-wrap ... max-md:justify-start` action cell.
- `Tabs` gains `max-sm:rounded-xl` for the three-tab wrap at 375px, as plan step 10 asks, so the shared kit change is scoped to
  the mobile wrap and does not alter the desktop pill.
