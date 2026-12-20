Reviewer: ui
Reviewed commit: 01e88c3950e47cbc2bd56e1c1dc9ca5aa950131f
Scope: re-review since 17aee9b9669dfef42b039407a8fb88dbd09ffe59
Blocking: 0
Advisory: 1

# UI review: contact form, round 3

## Summary

Re-reviewed the diff since round 2, which changes no UI markup: `lib/contact/contact-form.ts` gives control characters in the name their own error text, and `__tests__/unit/lib/contact/contact-form.test.ts` updates the test to match. The new copy ("Your name can't contain line breaks or hidden characters.") is plain, in the same register as the other messages, and renders through the existing field error. The finding that matters is that feedback item 11 is ticked but `docs/features/contact-form/description.md` still doesn't record the signed-in header decision under "Differs from the design".

## Previous findings

No blocking findings in round 2.

## Findings

### [ADVISORY] Feedback item 11 is ticked but the header decision isn't in description.md

**File:** `docs/features/contact-form/description.md:114-122`
**Area:** docs (feature spec, `description.md`)
**Criterion:** UI consistency
**Impact:** Tiny: one bullet in `description.md`, docs only, no behaviour change

Kit's round 2 request 11 asked for the decision that signed-in visitors' name, role switch and Sign out sit in the drawer at every width to be recorded in `description.md` under "Differs from the design", and `feedback.md` ticks it. The "Differs from the design" list has no header bullet, so the spec still implies the design's bar layout. The reasoning is in `plan.md` (Approach, the header paragraph), so the decision exists, but not where Kit asked for it. This is the same point as the open round 2 advisory on `components/SiteHeader.tsx:66-75`, which still stands and is in the advisory issue. Suggested: add the bullet below to the list at line 114 of `description.md`, or un-tick item 11 if the plan is meant to be the record.

**Suggested fix:**

```md
<!-- description.md, "Differs from the design", add after the "Contact is in the owner's main nav" bullet -->
- Signed-in visitors' name, role switch and Sign out are in the drawer at every width, not in the bar from `lg`:
  the owner's eight links fill the bar from `lg`.
```

## Working well

- The copy change keeps the project's wording style: "Your name can't contain line breaks or hidden characters." reads like the other field messages in `lib/contact/contact-form.ts`, and the test asserts the exact string, so a later copy edit has to be made in both places on purpose.
