Reviewer: ui
Reviewed commit: f4835d830e4e1d3b2f7f5a39637b603c626acb81
Scope: re-review since c30e3b74119cff828798e34d0f30611e9134fc95
Blocking: 0
Advisory: 2

# UI review: demo inbox, round 2

## Summary

I re-reviewed the round 1 feedback changes in `app/inbox/page.tsx`, `app/inbox/_components/MessageList.tsx`, `app/inbox/error.tsx`, `app/inbox/[id]/page.tsx` and `app/globals.css`. The three UI advisories from round 1 are fixed: the list and message column now share one centred `max-w-inbox` (52rem) token, the admin no longer sees the owner's explanatory copy, and the subject wraps on a narrow phone. The most useful remaining finding is that the description's Design section does not record the admin banner decision or the new error copy, so the written record no longer matches the build.

## Resolved advisories

- Inbox list is not centred like the other narrow content pages
- Inbox column is narrower than the design
- Admin sees the owner's explanatory copy on the inbox

## Findings

### [ADVISORY] Description does not record the admin banner or the new error copy

**File:** `docs/features/demo-inbox/description.md:110`
**Area:** docs (feature description, Design section)
**Criterion:** UI consistency
**Impact:** Tiny: one or two lines in the description, no code change

The design shows the "Nothing here was really emailed." banner and the empty-state explanation to every role. The build now hides both from admins (`app/inbox/page.tsx:23` and `:38`, gated on `session.user.role === "OWNER"`), which is the deliberate change made in round 1 feedback item 7. The "Differs from the design" list (lines 110 to 116) does not mention it, and line 48 still says the error alert reads "We could not load the inbox.", while the built boundary now reads "We could not load this page." (`app/inbox/error.tsx:17`, per feedback item 2). The UI is correct for the request. The record should say so, so a later reviewer does not take the owner-only copy for a regression against the design.

Suggested fix: add to the "Differs from the design" list, in the description's own wording:

```md
- The info alert and the empty-state explanation show to owners only; admins see the list and the empty-state title and link (the design shows both to every role).
```

and change line 48 to: Inbox can't load: error alert "We could not load this page." with "Try again" and "Back to inbox".

### [ADVISORY] "Back to inbox" on the inbox error state points back at the same page

**File:** `app/inbox/error.tsx:21`
**Area:** Next.js app: the inbox route (`app/inbox`), shared by `/inbox` and `/inbox/[id]`
**Criterion:** UX
**Impact:** Tiny: the link can be dropped on `/inbox` or the boundary can take a prop; no behaviour change elsewhere

The boundary is shared, so on `/inbox` itself the "Back to inbox" button links to the page that just failed, next to "Try again". On `/inbox/[id]` it is the right move. On the list page it reads as a second retry and is slightly misleading. Suggested fix: keep the link on the message page only, for example by moving it into a `app/inbox/[id]/error.tsx` and keeping the list boundary to "Try again", or by reading the pathname with `usePathname()` in this client component and rendering the link only when it is not `INBOX_PATH`. The first option is the simpler, and it keeps the boundary shared on purpose as the round 1 note says.

## Working well

- `app/inbox/page.tsx`, `app/inbox/[id]/page.tsx` and `app/inbox/error.tsx` now all use the same `max-w-inbox` column, so the list, the message view and the error state sit on one centre line on wide screens, and the content no longer jumps when a message opens.
- The subject in `app/inbox/_components/MessageList.tsx:16` takes `min-w-0` and `line-clamp-2`, so a long subject and the "New" badge wrap inside the row at 375 px, and the row stays even with the time on the right.
