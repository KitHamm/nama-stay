Reviewer: security
Reviewed commit: e199f9ab8db4f8f71b4ea1de7edf66b3f4955934
Scope: re-review since 51094a2d666a70490a13af853b6051393e709f87
Blocking: 0
Advisory: 0

# Security review: demo-auth, round 2

## Summary

This round's diff carries out Kit's three round-1 requests: IPv6 /64 bucketing in `lib/auth/client-ip.ts`, a pre-check
in `lib/demo/create-demo-session.ts` that runs before any hashing, and moving the IP hashing and throttle check inside
the try block in `app/actions/auth.ts`. I followed `hashIp` into all three places that call it (`createDemoAccount`,
`authorize`, `authorizeSwitch`), so the bucketing now covers both the creation limit and the login throttle. A refused
creation now costs two indexed queries and no bcrypt work. The locked re-check inside the transaction still decides
the outcome, so the pre-check can't be raced past the cap. I found nothing new.

## Previous findings

Round 1 had no blocking findings.

## Resolved advisories

- Demo creation hashes the password before checking the rate limit
- Per-IP limits count each IPv6 address separately

## Findings

No findings.

## Working well

- `refusalFor` is one function used for both the lock-free pre-check and the locked re-check. The two checks can't
  drift apart, and the transaction stays the authoritative one.
- `ipBucket` handles `::` expansion, zone IDs and IPv4-mapped addresses. If it can't parse an address, it returns the
  input unchanged, and IPv4 addresses always come back unchanged. So existing IPv4 hashes stay stable, and a strange
  value can't throw inside `authorize`.
