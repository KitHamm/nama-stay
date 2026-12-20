Reviewer: security
Reviewed commit: 01e88c3950e47cbc2bd56e1c1dc9ca5aa950131f
Scope: re-review since 17aee9b9669dfef42b039407a8fb88dbd09ffe59
Blocking: 0
Advisory: 0

# Security review: Contact form, round 3

## Summary

This diff answers feedback request 10. It gives the control-character check on `name` in `lib/contact/contact-form.ts`
its own error message, `NAME_HAS_CONTROL`, and updates the matching unit test. The regex `/^[^\p{Cc}]*$/u` is still in
the shared schema that the Server Action runs on the server, so line breaks still can't reach the From header of the
studio copy. The new message is a fixed string that doesn't echo what the visitor typed, so it can't leak or inject
anything. I found nothing blocking.

## Previous findings

None: round 2 had no blocking findings.

## Findings

No findings.

## Working well

- Only the error text changed. The check and its position after `trim`, `min` and `max` are the same, and the test
  still covers `\n`, `\r\n` and `\t`.
