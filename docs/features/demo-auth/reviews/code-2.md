Reviewer: code
Reviewed commit: e199f9ab8db4f8f71b4ea1de7edf66b3f4955934
Scope: re-review since 51094a2d666a70490a13af853b6051393e709f87
Blocking: 0
Advisory: 0

# Code quality review: demo-auth, round 2

## Summary

Reviewed the diff since round 1: IPv6 /64 bucketing in `lib/auth/client-ip.ts`, the pre-lock refusal check in `lib/demo/create-demo-session.ts`, the `createDemoAccount` error handling in `app/actions/auth.ts`, and the tests for each. Round 1 had no blocking findings. The changes are correct and tested, and I found nothing new.

## Previous findings

Round 1 had no blocking findings.

## Resolved advisories

- `hashIp` can throw outside the try block in `createDemoAccount`

## Findings

No findings.

## Against the description

- Hourly per-IP limit (5) and live cap (200), serialised by an advisory lock: met. The authoritative check is still made under the lock, and the new pre-check only saves bcrypt work.
- Login throttle and IP handling (stored only as an HMAC): met. IPv6 is now bucketed by /64 and IPv4-mapped addresses count as IPv4. IPv4 hashes are unchanged.
- All other round 1 requirements: unchanged and still met.

## Working well

- `refusalFor` is shared by the pre-check and the locked check, so the limit logic exists once. The pre-check is clearly marked as non-authoritative.
- `ipBucket` returns unreadable input unchanged, so existing hashes don't move. The tests pin this down, along with the /64 and IPv4-mapped cases and the no-bcrypt-when-refused behaviour.
