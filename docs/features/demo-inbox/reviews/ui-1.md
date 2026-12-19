Reviewer: ui
Reviewed commit: c30e3b74119cff828798e34d0f30611e9134fc95
Scope: full review since d08fa21d931554f8e709c824a1dfa4930048befa
Blocking: 0
Advisory: 3

# UI review: demo inbox, round 1

## Summary

I reviewed the inbox list, the message page, their error boundary, `MessageList`, `EmailMessage`, `MarkRead`, the `MailIcon` and the owner and admin nav changes against the design file's `#/inbox` and `#/inbox/[id]` screens and the built kit. Every screen the design names is built with its sections and states (default, empty, error, message view, nav links), and the "Differs from the design" items are followed. The main finding is layout: the inbox list is left-aligned in the wide container while the narrow pages around it (FAQ, sign-in, the message page) are centred, so the list and the message page don't sit in the same column on wide screens. I could not render the pages, so the owner nav at 1024 px is unchecked (see the note under Working well).

## Findings

### [ADVISORY] Inbox list is not centred like the other narrow content pages

**File:** `app/inbox/page.tsx:22`
**Area:** Next.js app: the inbox route (`app/inbox`)
**Criterion:** UI consistency
**Impact:** Tiny: one class change, no behaviour change

The list wrapper is `<div className="grid max-w-narrow gap-6">` with no `mx-auto`, so the list hugs the left edge of the `max-w-6xl` container. The FAQ page, the sign-in page and the message page all put their narrow content in `mx-auto w-full max-w-narrow` (`app/faq/page.tsx:21`, `app/sign-in/page.tsx:21`, `app/inbox/[id]/page.tsx:20` via the same centred pattern as `app/book/_components/BookPageFrame.tsx:8`). On a wide screen the list therefore sits at a different x-position from the message it opens, and the content jumps when a message is opened. The design centres its inbox column too (`container container--narrow`). Suggested fix: centre the list the way the FAQ does, as one wrapper:

```tsx
// before
<div className="mx-auto w-full max-w-6xl px-5 pb-16">
	<div className="grid max-w-narrow gap-6">
// after
<div className="mx-auto grid w-full max-w-narrow gap-6 px-5 pb-16">
```

The page header stays where the other list pages put it; only the content column moves.

### [ADVISORY] Inbox column is narrower than the design

**File:** `app/inbox/page.tsx:22`
**Area:** Next.js app: the inbox route (`app/inbox`)
**Criterion:** UI consistency
**Impact:** Tiny: one value; a token is needed only if the width is to be shared

The design's `#/inbox` column and the message view are both `max-width:52rem` (832 px). The built list and message page use `max-w-narrow` (46rem, 736 px), the project's narrow token. The description's "Differs from the design" list does not mention the width. The narrower column is a reasonable use of the token, and the design's 52rem has no token in `globals.css`. If the width should match the design, the choice is either to add a `--container-inbox` token in the `@theme` block or to accept 46rem and say so in the description. Nothing is broken at either width.

### [ADVISORY] Admin sees the owner's explanatory copy on the inbox

**File:** `app/inbox/page.tsx:23`
**Area:** Next.js app: the inbox route (`app/inbox`), reached from the admin nav
**Criterion:** Project standards (§11): "Admin dashboards stay minimal: no explanatory 'what is this' copy."
**Impact:** Small: a conditional on the role in one page, or a note in the description

The admin nav now links to `/inbox` (`lib/site/navigation.ts`, `ADMIN_NAV`), and the page shows the same info banner ("Nothing here was really emailed.") and the same empty-state explanation to both roles. The design does the same, so this follows the design rather than a mistake. It does sit against the §11 rule for admin screens, and the description does not say that the admin version is deliberate. Either keep it and record the decision in the description, or show the banner to owners only (`requireUserPage` gives the role). Suggested check, not a change required to ship: state in the description that the inbox copy is shared on purpose.

## Working well

- The message view matches the design's `.mail` values exactly: `rounded-md`, `shadow-soft`, a `bg-surface-sunken` header band, `px-6 py-6` body with `gap-4`, and the `ink-muted` sign-off. The list uses the design's `rounded-lg` surface and the 4.5rem row minimum, with the inset `focus-visible:-outline-offset-3` so the focus ring sits inside the `overflow-hidden` list.
- The error boundary (`app/inbox/error.tsx`) follows `app/account/error.tsx` line for line: the page header, an error `AlertBanner`, and a `secondary` `sm` Try again, with no error text shown.
- Owner and admin nav order follows the description. Not rendered: the owner bar now has seven links plus the account actions at `lg` (1024 px), which the plan already lists under Assumptions. A browser check at 1024 px before merge would settle it.
