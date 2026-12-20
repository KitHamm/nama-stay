Reviewer: ux
Reviewed commit: 01e88c3950e47cbc2bd56e1c1dc9ca5aa950131f
Scope: re-review since 17aee9b9669dfef42b039407a8fb88dbd09ffe59
Blocking: 0
Advisory: 0

# UX review: contact form, round 3

## Summary

The only code change since the last review is in `lib/contact/contact-form.ts`, plus its test. A name containing a control character now gets its own message, "Your name can't contain line breaks or hidden characters.", instead of the misleading "Enter your name." The message is clear and non-technical. It reaches the field through the same error path as the other name errors. Nothing else in the journeys changed.

## Previous findings

The previous review (ux-2) had no blocking findings.

## Findings

No findings.

## Journeys walked

- Visitor sends a message: completes. The name error now matches the cause.
- Validation error, then fix and resend: completes. The change did not touch input retention or the field-level error display.

## Working well

- The new error message says what is wrong and what to do, and the test pins the exact wording.
