Reviewer: ux
Reviewed commit: e031e2164d1b06a5fcc1e0cd0ecfe18c65b13fce
Scope: full review since c062657b5c97f31c4183824914ef608dc56f013c
Blocking: 0
Advisory: 3

# UX review: class-timetable, round 1

## Summary

I walked the visitor, "See sessions", owner and admin journeys, and the failure, expired-demo and empty-week paths. I read `app/timetable/page.tsx`, `layout.tsx`, `loading.tsx`, `ClassFilter.tsx`, `SessionCard.tsx` and the link changes in Home, Classes, 404 and `lib/site/navigation.ts`. Every journey in `description.md` completes. The filter works with and without JS, and the empty, loading and error states exist. I found nothing blocking. The three advisories are about screen reader feedback after a filter change, the 1024px column width and the removal of the demo CTA from Home.

## Findings

### [ADVISORY] Timetable > change the class filter: screen reader users get no announcement that the results changed

**File:** `app/timetable/_components/ClassFilter.tsx:30`
**Area:** `app/timetable` (public site)
**Criterion:** Accessibility
**Impact:** Small: one live region in the page or layout

With JS, changing the select reloads the week in place and focus stays on the select. The loading skeleton is `role="status"`, but it is replaced as soon as the week arrives. A screen reader user hears nothing like "N sessions shown" and has to navigate to find out whether the filter did anything. Add a visually hidden `aria-live="polite"` summary, for example "Showing 6 sessions for Doga". Alternatively, give the week region a heading that names the filter.

### [ADVISORY] Timetable > view at 1024px: seven columns are narrow for the cards

**File:** `app/timetable/page.tsx:45`
**Area:** `app/timetable` (public site)
**Criterion:** UX
**Impact:** Small: change the breakpoint or column rule

`lg:grid-cols-7` starts at 1024px. After the page padding and gaps, each column is about 125px wide. The time range, "with <instructor>" and the badges ("Only 2 left" plus "Owner joins") will wrap or look cramped there. Consider `xl:grid-cols-7` and keep the two-column layout up to `xl`. The skeleton in `loading.tsx` follows the same breakpoint.

### [ADVISORY] Home > hero and closing CTA: the "Try the demo" entry is gone from the page body

**File:** `app/page.tsx:43`
**Area:** `app/` (public site)
**Criterion:** UX
**Impact:** Tiny: confirm it against the design

Both "Try the demo" buttons became timetable or classes links, as the description asks. A first-time visitor no longer has a body call to action for the demo sign-in. Check that `/sign-in` stays prominent in the header or footer. If it doesn't, this is a discoverability gap. It matches the design as written, so it is advisory.

## Journeys walked

- Visitor, signed out, opens the timetable from the nav, the drawer, the footer, Home or the 404 page: completes. The week shows seven days with "Today" and "Tomorrow", started sessions drop off, and a day with nothing on says "No sessions."
- Visitor filters by class with JS: completes. The optimistic select keeps focus and the URL updates with no scroll jump. The back button works because `router.push` is used.
- Visitor filters without JS: completes. It is a GET form with a "Show" button. An unknown or empty slug shows all classes, and the select shows "All classes".
- Filter with no matches: completes. It shows "No sessions to show" with a "Show all classes" button.
- Empty week with no filter: completes, with its own "Nothing on in the next seven days" message.
- From Classes, "See sessions": completes. The link goes to `/timetable?class=<slug>`, with a screen reader suffix naming the class.
- Owner and admin (signed in): completes. The page uses the same code path and the DAL scopes by demo session. There is no admin nav link, as specified.
- Demo expired mid-browse: completes. It falls back to the template view through the DAL.
- Loading: completes. The skeleton is announced as "Loading", and the header and filter stay mounted in the layout.
- Failure: falls through to the shared error page, as specified.
- Phone at 375px: the week stacks into one column, the select is full width and the cards have no horizontal overflow, so it completes.
- Keyboard: completes. It uses a native labelled select and a real submit button.

## Working well

- Putting the header and filter in `layout.tsx` outside the loading boundary keeps focus on the select while the week reloads.
- `resolveClassFilter` treats missing, repeated and unknown slugs as "All classes" without an error. The select and the results never disagree.
