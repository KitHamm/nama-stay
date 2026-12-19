# Class timetable: plan

## Approach

`/timetable` is a read-only public page built from what exists: `listUpcomingSessions` and `listClassTypes` in
`lib/dal/studio.ts` already return the visitor's own demo session's rows signed in and the computed template signed out
(and fall back when a demo has expired), so the page never branches on who is looking and nothing in the DAL changes.
The pure work (seven London days, day headings, the spots badge, reading the `class` param) goes in one new tested
module, `lib/studio/timetable.ts`, on top of `lib/dates/london-time.ts`.

The route is split in two on purpose. `app/timetable/layout.tsx` renders the page header, the class filter and the
badge key; `app/timetable/page.tsx` renders the week. `loading.tsx` wraps only the page, never the layout in the same
folder, so when the filter changes the URL the select stays mounted (focus stays on it, nothing jumps) while the week
below shows the skeleton and then the new results. Had the filter lived in the page, the loading boundary would
replace it on every filter change and focus would be lost. The filter is a `next/form` GET form with a "Show" button,
so it works without JavaScript. With JavaScript, changing the select pushes the new URL with `scroll: false`. The
layout reads the selected class from `useSearchParams` in the client filter; the route is dynamic (the root layout
reads the session), so that renders on the server with the real params and needs no Suspense boundary.

Spots left are `capacity - bookedDogs`, with booked dogs 0 until class-booking adds bookings, so every card truthfully
shows full capacity while the almost-full and full states are already built. Errors go to the existing `app/error.tsx`
(it wraps this route's layout and page) and are logged by `instrumentation.ts`.

## Changes at a glance

- Data model: none
- Dependencies: none
- Routes, actions and components:
    - new: `app/timetable/layout.tsx`, `app/timetable/page.tsx`, `app/timetable/loading.tsx`,
      `app/timetable/_components/ClassFilter.tsx`, `app/timetable/_components/SessionCard.tsx`,
      `components/ui/Select.tsx`, `components/ui/EmptyState.tsx`, `lib/studio/timetable.ts`
    - changed: `lib/dates/london-time.ts` (two helpers), `components/ui/Badge.tsx` (two tones),
      `components/ui/icons.tsx` (two icons), `lib/site/navigation.ts`, `app/page.tsx`, `app/classes/page.tsx`,
      `app/not-found.tsx`
    - no Server Actions, no route handlers
- Exceptions to the gate: none

## Build order

### 1. Timetable logic and London time helpers

Files: `lib/dates/london-time.ts` (change), `lib/studio/timetable.ts` (new)

In `lib/dates/london-time.ts`, add below `londonDateOf`:

```ts
const LONDON_TIME = new Intl.DateTimeFormat("en-GB", {
	timeZone: STUDIO_TIME_ZONE,
	hour: "2-digit",
	minute: "2-digit",
	hourCycle: "h23",
});

/** The London wall-clock time at `instant`, "HH:MM" on the 24-hour clock ("09:30"). */
export function formatLondonTime(instant: Date): string {
	return LONDON_TIME.format(instant);
}

/** A stable key for a calendar date, "YYYY-MM-DD", for comparing and grouping dates. */
export function calendarDateKey(date: CalendarDate): string {
	return `${date.year}-${String(date.month).padStart(2, "0")}-${String(date.day).padStart(2, "0")}`;
}
```

Create `lib/studio/timetable.ts`. It must stay pure (no `server-only`, no DAL or Prisma imports, type imports only from
elsewhere), because the client filter imports it. Contents, in this order:

```ts
import { addCalendarDays, calendarDateKey, dayOfWeek, londonDateOf, type CalendarDate } from "@/lib/dates/london-time";

/** The timetable shows today and the next six London calendar days. */
export const TIMETABLE_DAYS = 7;

/** At this many spots left or fewer (but more than 0) a session shows "Only N left". */
export const ALMOST_FULL_AT = 2;

export const TIMETABLE_PATH = "/timetable";

// Fixed names rather than Intl, so labels never depend on the server's ICU data (en-GB "Sept", for one).
const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export type TimetableDay<S> = {
	/** calendarDateKey of the day, for React keys and heading ids. */
	key: string;
	/** "Today", "Tomorrow", then the weekday name ("Monday"). */
	heading: string;
	/** "19 Dec", shown beside the heading. */
	dateLabel: string;
	/** "Sat 19 Dec", used in each card's screen reader label. */
	shortLabel: string;
	sessions: S[];
};

export type SpotsStatus = "open" | "almost" | "full";
```

Functions (all exported, each with a one-line doc comment):

- `dayMonthLabel(date: CalendarDate): string` returns `` `${date.day} ${MONTH_SHORT[date.month - 1]}` `` ("19 Dec").
- `shortDateLabel(date: CalendarDate): string` returns `` `${WEEKDAY_SHORT[dayOfWeek(date)]} ${dayMonthLabel(date)}` ``.
- `buildWeek<S extends { startsAt: Date }>(sessions: readonly S[], now: Date): TimetableDay<S>[]`:
    1. `const today = londonDateOf(now);`
    2. build `TIMETABLE_DAYS` days with `Array.from({ length: TIMETABLE_DAYS }, (_, offset) => ...)`: `date =
       addCalendarDays(today, offset)`, `heading` is `"Today"` for offset 0, `"Tomorrow"` for 1, otherwise
       `WEEKDAY_NAMES[dayOfWeek(date)]`; `key`, `dateLabel`, `shortLabel` from the helpers above; `sessions: []`.
    3. `const byKey = new Map(days.map((day) => [day.key, day]));`
    4. for each session in input order: skip it when `session.startsAt.getTime() <= now.getTime()` (comment: a session
       that has started drops off, even though the DAL already filters, so the page holds the rule whatever feeds it);
       otherwise `byKey.get(calendarDateKey(londonDateOf(session.startsAt)))?.sessions.push(session)`. Sessions outside
       the seven days find no day and are dropped (the DAL returns 28 days).
    5. return `days`. Input order is kept inside a day (the DAL returns time order).
- `spotsLeft(capacity: number, bookedDogs: number): number` returns `Math.max(0, capacity - bookedDogs)`.
- `spotsStatus(left: number): { status: SpotsStatus; label: string }`: `left <= 0` gives `{ status: "full", label:
  "Full" }`; `left <= ALMOST_FULL_AT` gives `{ status: "almost", label: `Only ${left} left` }`; otherwise `{ status:
  "open", label: `${left} spots left` }`.
- `resolveClassFilter(raw: string | readonly string[] | null | undefined, slugs: readonly string[]): string | null`:
  take `raw` itself when it is a string, `raw[0]` when it is an array of exactly one, otherwise `null`; trim it; return
  it only if `slugs.includes(value)`, else `null`. Doc comment: the slug only ever matches the visitor's own class
  types, and anything else (missing, empty, unknown, repeated) means all classes.
- `timetableHref(slug: string | null): string` returns `TIMETABLE_PATH` for `null` or `""`, otherwise
  `` `${TIMETABLE_PATH}?class=${encodeURIComponent(slug)}` ``.

Done when: `npm run checks` passes, and `buildWeek([], now)` returns seven days headed Today, Tomorrow and five weekday
names.

### 2. UI kit: badge tones, select, empty state, icons

Files: `components/ui/Badge.tsx` (change), `components/ui/icons.tsx` (change), `components/ui/Select.tsx` (new),
`components/ui/EmptyState.tsx` (new)

`Badge.tsx`: extend `BadgeTone` to `"brand" | "info" | "accent" | "warning" | "muted"` and add to `TONES`:

- `warning: "bg-warning-soft text-warning"` (the design's almost-full badge)
- `muted: "bg-surface-sunken text-ink-muted ring-1 ring-border-strong ring-inset"` (the design's full badge)

Update the doc comment to name the new uses: a session's spots, almost full (warning) and full (muted).

`icons.tsx`: add two `LineIcon` icons after `PlusIcon`, same shape as `PlusIcon`:

- `ChevronDownIcon`: `<path d="m6 9 6 6 6-6" />`
- `CalendarIcon`: `<rect x="4" y="5.5" width="16" height="14" rx="2.5" />` and `<path d="M4 10h16M9 3.5v4M15 3.5v4" />`

`Select.tsx`, a labelled native select, styled like `Field`'s input (no `"use client"`):

```tsx
import type { ComponentProps } from "react";
import { ChevronDownIcon } from "@/components/ui/icons";

export type SelectProps = Omit<ComponentProps<"select">, "id"> & { id: string; label: string };

/** A labelled native select. The native control keeps keyboard and screen reader behaviour; only its look is styled. */
export function Select({ id, label, className, children, ...rest }: SelectProps) {
	return (
		<div className={`grid gap-1.5 ${className ?? ""}`}>
			<label htmlFor={id} className="text-sm font-semibold text-ink">
				{label}
			</label>
			<div className="relative">
				<select
					id={id}
					className="min-h-12 w-full cursor-pointer appearance-none rounded-sm border-2 border-border-strong bg-surface-raised py-2.5 pr-11 pl-3.5 text-base text-ink transition-colors hover:border-ink-muted focus-visible:border-focus disabled:cursor-not-allowed disabled:border-border disabled:bg-surface-sunken disabled:text-ink-muted"
					{...rest}
				>
					{children}
				</select>
				<ChevronDownIcon className="pointer-events-none absolute top-1/2 right-3.5 size-4.5 -translate-y-1/2 text-ink" />
			</div>
		</div>
	);
}
```

`EmptyState.tsx`, the design's empty panel:

```tsx
import type { ReactNode } from "react";

type EmptyStateProps = { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode };

/** A dashed panel for "nothing to show": an optional icon, an h2, an optional explanation and an optional action. */
export function EmptyState({ icon, title, children, action }: EmptyStateProps) {
	return (
		<div className="grid justify-items-center gap-3 rounded-lg border-2 border-dashed border-border-strong bg-surface-raised px-6 py-12 text-center">
			{icon}
			<h2 className="text-xl">{title}</h2>
			{children ? <p className="max-w-md text-ink-muted">{children}</p> : null}
			{action}
		</div>
	);
}
```

(`border-2` because Tailwind has no 1.5px width, as in `button-classes.ts`; `max-w-md` is 28rem, the nearest scale step
to the design's 30rem.)

Done when: `npm run checks` passes and existing uses of `Badge` are unchanged.

### 3. Session card and class filter

Files: `app/timetable/_components/SessionCard.tsx` (new), `app/timetable/_components/ClassFilter.tsx` (new)

`SessionCard.tsx` (Server Component):

```tsx
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import type { UpcomingSession } from "@/lib/dal/studio";
import { formatLondonTime } from "@/lib/dates/london-time";
import { spotsStatus, type SpotsStatus } from "@/lib/studio/timetable";

export const SPOTS_TONE: Record<SpotsStatus, BadgeTone> = { open: "brand", almost: "warning", full: "muted" };

type SessionCardProps = { session: UpcomingSession; dayLabel: string; spotsLeft: number };
```

`UpcomingSession` must be imported with `import type` (the DAL file is `server-only`; a type import is erased).
Render:

- `const start = formatLondonTime(session.startsAt)`, `end = formatLondonTime(session.endsAt)`,
  `const spots = spotsStatus(spotsLeft)`, `const full = spots.status === "full"`.
- `<article aria-label={`${session.classType.name}, ${dayLabel} at ${start}`}` with classes
  `grid min-w-0 gap-2 rounded-md border border-border p-4 lg:p-3` plus `bg-surface-sunken` when `full` (the design's
  sunken card, no shadow), else `bg-surface-raised shadow-soft`.
- `<p className="font-bold tabular-nums">{start}<span className="text-ink-muted"> – {end}</span></p>` (an en dash
  with a space each side, "09:30 – 10:10").
- `<h3 className="text-xl leading-tight lg:text-lg">{session.classType.name}</h3>` (the base layer already gives h3 the
  display font and weight 500).
- `<p className="text-sm text-ink-muted">with {session.instructor.name}</p>`
- `<div className="flex flex-wrap items-center gap-1.5">` with `<Badge tone={SPOTS_TONE[spots.status]}>{spots.label}</Badge>`
  and, when `session.classType.ownerAttends`, `<Badge tone="accent">Owner joins</Badge>`.
- No Book or Full button (differs from the design: class-booking adds them).

`ClassFilter.tsx` (Client Component, `"use client"`):

```tsx
"use client";

import Form from "next/form";
import { useRouter, useSearchParams } from "next/navigation";
import { useOptimistic, useTransition, type ChangeEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Select";
import { resolveClassFilter, TIMETABLE_PATH, timetableHref } from "@/lib/studio/timetable";

type ClassOption = { slug: string; name: string };

/**
 * The timetable's class filter. Without JavaScript it is a plain GET form and "Show" submits it. With JavaScript,
 * changing the select pushes the new URL without scrolling; this component lives in the timetable layout, outside the
 * loading boundary, so it stays mounted and keeps focus while the week reloads.
 */
export function ClassFilter({ options }: { options: readonly ClassOption[] }) {
	const router = useRouter();
	const searchParams = useSearchParams();
	// The route renders per request, so the server render already has the real params (no Suspense boundary needed).
	const selected = resolveClassFilter(searchParams.getAll("class"), options.map((option) => option.slug)) ?? "";
	// Shows the new choice at once; it settles on the URL's value when the navigation finishes.
	const [shown, setShown] = useOptimistic(selected);
	const [, startTransition] = useTransition();

	function handleChange(event: ChangeEvent<HTMLSelectElement>) {
		const slug = event.target.value;
		startTransition(() => {
			setShown(slug);
			router.push(timetableHref(slug || null), { scroll: false });
		});
	}

	return (
		<Form action={TIMETABLE_PATH} scroll={false} className="flex flex-wrap items-end gap-3">
			<Select id="class-filter" name="class" label="Class" value={shown} onChange={handleChange} className="w-full sm:w-64">
				<option value="">All classes</option>
				{options.map((option) => (
					<option key={option.slug} value={option.slug}>
						{option.name}
					</option>
				))}
			</Select>
			<Button type="submit" variant="secondary">
				Show
			</Button>
		</Form>
	);
}
```

`router.push` (not `replace`) so the back button steps through filters, the same as the no-JS form does. Options are
passed in display order (the DAL's `position` order); the component imports nothing from the DAL.

Done when: `npm run checks` passes.

### 4. The timetable route

Files: `app/timetable/layout.tsx` (new), `app/timetable/page.tsx` (new), `app/timetable/loading.tsx` (new)

`layout.tsx`:

```tsx
import { ClassFilter } from "@/app/timetable/_components/ClassFilter";
import { SPOTS_TONE } from "@/app/timetable/_components/SessionCard";
import { Badge } from "@/components/ui/Badge";
import { PageHeader } from "@/components/ui/PageHeader";
import { listClassTypes } from "@/lib/dal/studio";

// The header, filter and key sit in the layout, above the page's loading boundary, so a filter change reloads only the week.
export default async function TimetableLayout({ children }: LayoutProps<"/timetable">) {
	const classTypes = await listClassTypes();
	return (
		<>
			<PageHeader eyebrow="Timetable" title="The next seven days" lead="Pick a session and book your dogs in. Places are limited." />
			<div className="mx-auto w-full max-w-6xl px-5">
				<div className="mb-6 flex flex-wrap items-end justify-between gap-4">
					<ClassFilter options={classTypes.map(({ slug, name }) => ({ slug, name }))} />
					<ul aria-label="Key" className="flex flex-wrap gap-x-4 gap-y-2">
						<li><Badge tone={SPOTS_TONE.open}>Spots left</Badge></li>
						<li><Badge tone={SPOTS_TONE.almost}>Almost full</Badge></li>
						<li><Badge tone={SPOTS_TONE.full}>Full</Badge></li>
					</ul>
				</div>
			</div>
			{children}
		</>
	);
}
```

(Format the `<li>` lines with Prettier; shown compact here.)

`page.tsx`:

```tsx
import { connection } from "next/server";
import { SessionCard } from "@/app/timetable/_components/SessionCard";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { EmptyState } from "@/components/ui/EmptyState";
import { CalendarIcon } from "@/components/ui/icons";
import { listClassTypes, listUpcomingSessions } from "@/lib/dal/studio";
import { pageMetadata } from "@/lib/site/metadata";
import { buildWeek, resolveClassFilter, spotsLeft, TIMETABLE_PATH } from "@/lib/studio/timetable";

export const metadata = pageMetadata({
	title: "Timetable",
	description: "The next seven days of dog yoga sessions at Nama-Stay, with the spots left in each class.",
	path: "/timetable",
});
```

`export default async function TimetablePage({ searchParams }: PageProps<"/timetable">)`:

1. `await connection();` with the comment: the week depends on the current time, so the page renders per request and is
   never prerendered with a stale clock.
2. `const now = new Date();`
3. `const [params, classTypes, sessions] = await Promise.all([searchParams, listClassTypes(), listUpcomingSessions(now)]);`
4. `const classSlug = resolveClassFilter(params.class, classTypes.map((c) => c.slug));`
5. `const week = buildWeek(classSlug ? sessions.filter((s) => s.classType.slug === classSlug) : sessions, now);`
6. `const total = week.reduce((count, day) => count + day.sessions.length, 0);`
7. Return `<div className="mx-auto w-full max-w-6xl px-5 pb-16">` containing:
    - `total === 0 && classSlug`: `<EmptyState icon={<CalendarIcon className="size-14 text-brand" />} title="No sessions to
      show" action={<ButtonLink href={TIMETABLE_PATH} variant="secondary">Show all classes</ButtonLink>}>Nothing matches
      this filter in the next seven days. Try another class.</EmptyState>`
    - `total === 0` with no filter: `<EmptyState icon={<CalendarIcon className="size-14 text-brand" />} title="Nothing on
      in the next seven days" />` (no explanation and no button; differs from the design, which has only the filter
      state).
    - otherwise the week: `<div className="grid gap-6 lg:grid-cols-7 lg:items-start lg:gap-3.5">`, one
      `<section key={day.key} aria-labelledby={`day-${day.key}`} className="min-w-0">` per day with:
        - `<h2 id={`day-${day.key}`} className="mb-3.5 flex items-baseline justify-between gap-2 border-b border-border
          pb-2 text-xl lg:flex-col lg:items-start lg:gap-0 lg:text-lg"><span>{day.heading}</span> <small
          className="font-sans text-sm font-medium text-ink-muted">{day.dateLabel}</small></h2>`
        - `day.sessions.length` > 0: `<div className="grid gap-3 md:max-lg:grid-cols-2">` with `<SessionCard
          key={session.id} session={session} dayLabel={day.shortLabel} spotsLeft={spotsLeft(session.capacity, 0)} />`.
          Comment on the 0: no Booking model exists yet, so no dogs are booked; class-booking passes each session's
          booked dogs here.
        - otherwise `<p className="text-sm text-ink-muted">No sessions.</p>`

Layout by width: one column of days below `md`; at `md` to `lg` each day's cards sit two across; from `lg` the seven
days are seven columns (the design's wide layout).

`loading.tsx` (the design's week skeleton, shown under the layout while the page loads):

```tsx
// The week's skeleton. The header and filter are in the layout, so only the week is replaced while it loads.
export default function TimetableLoading() {
	return (
		<div role="status" aria-busy="true" aria-live="polite" className="mx-auto w-full max-w-6xl px-5 pb-16">
			<span className="sr-only">Loading</span>
			<div className="grid gap-6 lg:grid-cols-7 lg:gap-3.5">
				{Array.from({ length: TIMETABLE_DAYS }, (_, day) => (
					<div key={day} className="grid gap-3">
						<span className="block h-6.5 w-3/5 rounded-sm bg-surface-sunken motion-safe:animate-pulse" />
						<span className="block h-24 rounded-lg bg-surface-sunken motion-safe:animate-pulse" />
						<span className="block h-18 rounded-lg bg-surface-sunken motion-safe:animate-pulse" />
					</div>
				))}
			</div>
		</div>
	);
}
```

Import `TIMETABLE_DAYS` from `@/lib/studio/timetable`. Tailwind's `animate-pulse` stands in for the design's shimmer
gradient (which needs a colour that is not a token); under reduced motion it is the flat sunken block, as designed.

Done when: `npm run checks` and `npm run build:local` pass; signed out, `/timetable` shows seven days starting Today in
London time with no session that has started; `/timetable?class=doga` shows only Doga; `/timetable?class=nope` shows
every class with All classes selected; with JavaScript off, choosing a class and pressing Show filters the week.

### 5. Timetable links

Files: `lib/site/navigation.ts` (change), `app/page.tsx` (change), `app/classes/page.tsx` (change), `app/not-found.tsx`
(change)

`navigation.ts`: add `const TIMETABLE: NavLink = { label: "Timetable", href: "/timetable" };` after `CLASSES`, and put it
straight after `CLASSES` in `GUEST_NAV`, `OWNER_NAV` and `FOOTER_STUDIO_LINKS`. `ADMIN_NAV` is unchanged. The header,
drawer and footer already read these lists.

`app/page.tsx`:

- Hero buttons become `<ButtonLink href="/timetable" size="lg">View timetable <ArrowIcon className="size-4.5" /></ButtonLink>`
  then `<ButtonLink href="/classes" variant="secondary" size="lg">See the classes</ButtonLink>` (the hero's "Try the
  demo" goes, as designed; the header keeps Sign in).
- The closing CTA button becomes `<ButtonLink href="/timetable" size="lg">View timetable</ButtonLink>`.

`app/classes/page.tsx`: after the badges `<div>` in each card's text column, add
`<ButtonLink href={timetableHref(c.slug)} variant="secondary" className="justify-self-start">See sessions<span
className="sr-only"> for {c.name}</span></ButtonLink>` (import `ButtonLink` and `timetableHref`). The hidden text keeps
the four links distinct for screen readers. `justify-self-start` stops the link stretching across the grid column.

`app/not-found.tsx`: the secondary button becomes `<ButtonLink href="/timetable" variant="secondary">View
timetable</ButtonLink>`.

Done when: `npm run checks` passes; the guest and owner header, drawer and footer Studio column show Timetable after
Classes; the admin nav has no Timetable link; Home, Classes and 404 show the buttons above and "See sessions" on Puppy
Flow lands on `/timetable?class=puppy-flow` with Puppy Flow selected.

## Behaviour the tests must cover

- `buildWeek`: seven days from London today; headings Today, Tomorrow, then weekday names; date labels ("19 Dec") and
  short labels ("Sat 19 Dec"); sessions land on their London date, not their UTC date (a 00:30 BST session belongs to
  that London day); day boundaries and start times stay right across the March and October clock changes (a week that
  spans one); sessions that started at or before `now` are dropped; sessions after day seven are dropped; order within
  a day is kept; an empty input gives seven empty days.
- `formatLondonTime` in GMT and BST, and `calendarDateKey` zero-padding.
- `spotsStatus` thresholds: 3 or more "N spots left" (open), 2 and 1 "Only N left" (almost), 0 "Full"; `spotsLeft` never
  below 0.
- `resolveClassFilter`: a known slug is kept; missing, empty, whitespace, unknown, and repeated (`["a", "b"]`) give
  null; a single-item array is read; a slug from another demo session's class types (not in the visitor's list) gives
  null. `timetableHref` for null, empty and a slug.
- The page: the filter state ("No sessions to show", the body text, "Show all classes" linking to `/timetable`), the
  empty-week state ("Nothing on in the next seven days", no filter text, no button), "No sessions." on an empty day,
  and that an unknown slug shows every class.
- `SessionCard`: time range "09:30 – 10:10", class name, "with <instructor>", the spots badge, "Owner joins" only for
  owner-attended classes, the sunken style when full, the screen reader label "<class>, <Sat 19 Dec> at <09:30>", no
  Book button.
- `ClassFilter`: All classes first, then the given options in order; the select shows the resolved class (All classes
  for an unknown one); changing it pushes `/timetable?class=<slug>` (or `/timetable` for All classes) with
  `scroll: false`; it is a GET form to `/timetable` with a Show submit button and a `class` field.
- Demo-session scoping (integration): signed in, the timetable's sessions are the visitor's own demo session's only,
  and changing a session's capacity in the database changes the spots shown for that demo only, not another demo's
  nor the signed-out template; signed out, no database read.
- Navigation: Timetable after Classes for guest and owner, in the footer Studio column, never in the admin nav. Home
  hero and CTA, Classes "See sessions" (one per class, to its slug) and the 404 secondary button.
- Existing tests that this feature makes wrong and the test writer updates: `__tests__/unit/lib/site/navigation.test.ts`
  (the guest and owner label lists, and "timetable" in the never-linked list), `__tests__/unit/components/SiteHeader.test.tsx`
  (`timetable` in the `UNBUILT` pattern and the expected link lists), `__tests__/unit/app/pages.test.tsx` (the 404's
  "See the classes" link is now "View timetable"). No test file is deleted.
- Accessibility: `npm run test:a11y` covers `/timetable` signed out, with a filter that matches and one that does not,
  and the page still has one h1.

## Out of scope

- Book and Full buttons and real booked counts (class-booking).
- The admin's own timetable and attendee lists (admin-timetable); no Timetable link in the admin nav.
- Waitlists (v1). Sitemap entries (the site is noindex and has no sitemap).

## Assumptions

- The empty-week state has a title only ("Nothing on in the next seven days"), with no explanatory sentence, since the
  description gives none.
- The badge key is labelled "Key" for screen readers (the design gives it no label).
- The filter's JavaScript path uses `router.push`, so Back steps through filter choices, matching the no-JS form.
- "All classes" submitted without JavaScript produces `/timetable?class=`, which the page reads as all classes.
- The skeleton pulses (`animate-pulse`) instead of the design's shimmer gradient, to avoid a colour that is not a token.
- Class names on cards are `h3` headings under each day's `h2` (the design uses plain text), so screen reader users can
  move between sessions.
- The Show button stays visible with JavaScript on; the description does not ask for it to be hidden.
