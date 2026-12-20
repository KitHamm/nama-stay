Reviewer: ui
Reviewed commit: 17aee9b9669dfef42b039407a8fb88dbd09ffe59
Scope: re-review since 5e12739dd39e7d10c952b99b61a6093d56b0ccb6
Blocking: 0
Advisory: 1

# UI review: contact form, round 2

## Summary

Re-reviewed the round 1 fixes in `app/contact/_components/ContactForm.tsx` (the "Send another message" round reset and the sign-in return link), `app/contact/_components/StudioDetails.tsx` (the facts rhythm and the placeholder label), `app/contact/page.tsx` (the JSON-LD script, which renders nothing visible), and the shared header in `components/SiteHeader.tsx` and `components/MobileMenu.tsx`. Both round 1 style advisories are fixed and match `Eyebrow` and `/classes`. The one finding that matters is that the signed-in header now moves the name, role switch and Sign out out of the bar at every width, which the design shows in the bar from `lg`, and the description's "Differs from the design" list doesn't record it.

## Previous findings

No blocking findings in round 1.

## Resolved advisories

- Image placeholder label doesn't match the eyebrow style
- Studio details facts are spaced differently from the /classes facts

## Findings

### [ADVISORY] Signed-in header moves account actions out of the bar at every width

**File:** `components/SiteHeader.tsx:66-75` (and `components/MobileMenu.tsx:43`)
**Area:** `components/SiteHeader.tsx` (shared header, used by every signed-in page)
**Criterion:** UI consistency
**Impact:** Tiny: a line in `description.md` (docs only), or Medium if the bar is to show the actions again

The design's topbar (`docs/design/nama-stay/01-nama-stay-sit-stay-stretch.html`, `.topbar__actions` and the `menu-btn` rule at line 275) shows the signed-in name and Sign out in the bar from `lg`, and hides the menu button there. The built header now renders no account actions in the bar, and the menu button stays visible at `lg` for signed-in visitors (`wide={user !== null}`). The plan (Approach, lines 35-39) explains the choice: the owner's links and the account actions need about 1,270px and the row is capped at 1,112px. That reasoning holds, and the round 1 advisory allowed this option only "below xl", while this change applies from `lg`. The description's "Differs from the design" list doesn't mention the header, so the spec no longer matches what is built.

Suggested: keep the decision, but record it in `description.md` under "Differs from the design" (for example: "Signed-in visitors' name, role switch and Sign out are in the drawer at every width, because the owner's eight links fill the bar from lg"). If Kit wants the design's bar kept, the account actions move back into the bar from `xl`, which the round 1 advisory suggested, and the plan's width figures need rechecking against that.

**Suggested fix:**

```md
<!-- description.md, "Differs from the design" -->
- Signed-in visitors' name, role switch and Sign out are in the drawer at every width, not in the bar from `lg`:
  the owner's eight links fill the bar from `lg`.
```

## Working well

- The "Send another message" round reset is built as a keyed remount of `ContactFormRound`, so the action state is fresh and the name and address are kept, and the message field takes focus through `messageRef`. This follows the kit's pattern for focus after a result.
- `StudioDetails.tsx` now uses `gap-1.5` and `w-20`, the same as `/classes`, and the placeholder label uses `text-xs font-semibold tracking-eyebrow text-accent uppercase`, the same as `Eyebrow`. The accent on `brand-soft` is about 5:1 contrast, so the label is readable.
