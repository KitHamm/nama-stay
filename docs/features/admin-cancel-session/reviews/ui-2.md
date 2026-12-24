Reviewer: ui
Reviewed commit: c748172fecda443f0fa1c0a98980ede405789337
Scope: re-review since b9f190c57e5f0800769ce9ff8904deea2f7476bf
Blocking: 0
Advisory: 1

# UI design review: admin cancel session, round 2

## Summary

Re-reviewed the round 1 changes: `CancelledSessionNotice` and `useCurrentAdminNotice` in `app/admin/_components/AdminNotice.tsx`, the admin session page, `AdminSessionLink`, `CancelledBadge` and `Badge`, the owner's `UpcomingBookings` row, and `HeldSpotPanel`. All three round 1 points that applied to the screens are fixed: the page no longer stacks two banners after a cancel, the admin week card sinks a cancelled session as the timetable does, and the cancelled badge no longer uses the warning tone. The one new point is that the cancelled badge is now the same grey as the Past and Full badges.

## Previous findings

No blocking findings in round 1.

## Resolved advisories

- Cancelled session stacks two banners after a cancel
- Admin week card does not sink a cancelled session, the timetable card does
- Cancelled badge uses the warning tone that means "almost full"

## Findings

### [ADVISORY] Cancelled badge now shares the grey of Past and Full

**File:** `components/CancelledBadge.tsx:4` (and the tone comment in `components/ui/Badge.tsx:13-16`)
**Area:** `apps/web` and `apps/dashboard` (shared kit)
**Criterion:** UI consistency
**Impact:** Tiny: one line and one comment, no behaviour change

Moving `CancelledBadge` from `warning` to `muted` removes the amber that meant "almost full". The badge now uses the same `muted` tone as the Past badge on the admin week card and the Full badge on the timetable card (`SPOTS_TONE` for a full session). The Badge comment was written to say a cancelled session should stand apart from the grey Full and Past badges, and the new comment says the opposite. The word "Cancelled" still tells the reader the state, so nothing is lost for someone reading it, but a cancelled session and a full one now look alike at a glance. If that is intended, keep the change and let the comment say so. If not, consider a neutral tone with a stronger contrast, or the `danger`-style tone if the kit has one, after checking that it does not read as an error. Either way the comment should match the code.

## Working well

- The stacked-banner fix is clean: `CancelledSessionNotice` reads the current notice from a context that `AdminNoticeArea` already uses, so the success message shows alone after the cancel, and the cancelled banner returns on reload.
- `AdminSessionLink` changes one expression and updates its doc comment with it, so the week card and the timetable card now treat a cancelled session the same way for the background.
