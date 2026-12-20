Reviewer: code
Reviewed commit: 01e88c3950e47cbc2bd56e1c1dc9ca5aa950131f
Scope: re-review since 17aee9b9669dfef42b039407a8fb88dbd09ffe59
Blocking: 0
Advisory: 0

# Code review: contact-form, round 3

## Summary

The diff since the last review is two lines of code: `lib/contact/contact-form.ts` gains a `NAME_HAS_CONTROL` message used by the control-character regex, and `__tests__/unit/lib/contact/contact-form.test.ts` expects it. That answers feedback #10 exactly. Nothing else in code changed, and I found no new problems.

## Previous findings

Round 2 had no blocking findings.

## Resolved advisories

- Control-character error reuses the "name required" message

## Findings

No findings.

## Against the description

- Feedback #10 (own message for control characters in the name): met. `lib/contact/contact-form.ts:15,34` and the `it.each` test, which covers `\n`, `\r\n` and `\t`, now match.
- Feedback #11 (record the drawer decision under "Differs from the design" in `description.md`): ticked, but `description.md` has no such line. `plan.md` says Kit makes this edit himself, so it is not a code finding. It needs doing before ship.
- All other requirements: unchanged since round 2, which found them met.

## Working well

- The test change is the minimal one that matches the new message, and it still checks each control-character case.
- The message sits in a named constant beside the other field messages, and the abort order is unchanged. An empty name still shows "Enter your name."
