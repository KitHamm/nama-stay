Reviewer: security
Reviewed commit: e8fc1079584fb8346c81ffc06014162806e0207a
Scope: re-review since a198127466bfe277f71b9d46ca086b3db0695f39
Blocking: 0
Advisory: 0

# Security review: Studio schema, round 2

## Summary

The diff has two changes, both made for Kit's feedback requests. `lib/dal/index.ts` now wraps `getSignedInUser` in
React `cache`, and `__tests__/unit/lib/studio/generate-sessions.test.ts` now sorts with a numeric comparator. React
`cache` memoises per request on the server, so no user's session can leak into another request. `getSession` was
already cached for the whole request, so the wrapper changes nothing about which user is returned or when. Every
studio read in `lib/dal/studio.ts` still takes its `demoSessionId` from this server-side lookup. I found nothing to
raise.

## Previous findings

Round 1 had no blocking findings.

## Findings

No findings.

## Working well

- The cached `getSignedInUser` takes no arguments, so no caller can pass an ID or role into the lookup. Scoping still
  comes only from the signed session.
