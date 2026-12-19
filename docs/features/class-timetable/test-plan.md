Tests written up to: b03eea6e701f0b84ba9f7da3e278aa09e6afca2f

## Covered
- `buildWeek`: seven London days, headings, labels, started sessions dropped, day-eight dropped, order kept, empty week, BST late-night session on its London day, both clock changes - `__tests__/unit/lib/studio/timetable.test.ts` (unit)
- `spotsLeft`, `spotsStatus` thresholds, `resolveClassFilter` (known, trimmed, missing, empty, unknown, repeated, single array, other demo's slug), `timetableHref` - `__tests__/unit/lib/studio/timetable.test.ts` (unit)
- `formatLondonTime` in GMT, BST and across the clock change, `calendarDateKey` padding - `__tests__/unit/lib/dates/london-time-format.test.ts` (unit)
- `SessionCard`: time range, name, instructor, badge states, Owner joins, sunken style, aria label, no Book button - `__tests__/unit/app/timetable/_components/SessionCard.test.tsx` (unit)
- `ClassFilter`: option order, GET form with Show, selected value, unknown and repeated slug, push with `scroll: false` - `__tests__/unit/app/timetable/_components/ClassFilter.test.tsx` (unit)
- Page: day grouping, filter, unknown slug, filter empty state, empty-week state, "No sessions.", full capacity spots - `__tests__/unit/app/timetable/page.test.tsx` (unit)
- Home hero and CTA, Classes "See sessions" links - `__tests__/unit/app/timetable-links.test.tsx` (unit)
- Navigation: Timetable after Classes for guest and owner, not in admin nav, footer Studio column, header, 404 button - updated `__tests__/unit/lib/site/navigation.test.ts`, `__tests__/unit/components/SiteHeader.test.tsx`, `__tests__/unit/components/SiteFooter.test.tsx`, `__tests__/unit/app/pages.test.tsx` (unit; the first, second and fourth were changed on purpose because the plan adds the Timetable link and changes the 404 button)
- Demo-session scoping with the real database: own sessions only, capacity change shows for that demo only (not another demo or the signed-out template), Full at 0, signed out reads no database, filter against own class types, empty week - `__tests__/integration/app/timetable/page.test.ts` (integration)
- Round 1 changes: live result summary (all, one class, singular, zero, unknown slug), page title "Dog yoga timetable" with canonical kept, `SPOTS_TONE` in `lib/studio/timetable.ts` - `__tests__/unit/app/timetable/page.test.tsx`, `__tests__/unit/lib/studio/timetable.test.ts` (unit)
- Round 2: the announcement is read through the layout's `TimetableStatusRegion` with `TimetableSummary` (page rendered inside the region); the region stays mounted while its text changes. Three page tests were updated because feedback #8 moved the live region out of the page - `__tests__/unit/app/timetable/page.test.tsx` (unit)

## Not covered
- Focus kept on the select and no page jump when JS changes the filter - needs a browser (the unit test checks only `router.push` with `scroll: false`).
- Loading skeleton and error page - not unit-tested; `npm run test:a11y` is the plan's check for the new page.
- `listClassTypes` once per request via React `cache()` - needs a render pass; existing DAL tests cover results only.
- xl breakpoint and skeleton sizes - class names and layout, checked in a browser.
- `npm run test:a11y` additions for `/timetable` - not written here (Playwright e2e is outside this stage).

## Failing on purpose
- none
