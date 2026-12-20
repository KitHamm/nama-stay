Reviewer: security
Reviewed commit: 4f9af9008e4314b7259ff4768e744c842f59b473
Scope: full review since 964b3818195af43c8e59b8a75298a82ff24cc94c
Blocking: 0
Advisory: 0

# Security review: Demo maintenance, round 1

## Summary

I reviewed the new purge route `app/api/maintenance/purge-demos/route.ts`, the bearer check in
`lib/maintenance/maintenance-auth.ts`, the purge in `lib/demo/purge-expired-demos.ts`, the `proxy.ts` matcher change
and the server set-up in `deploy/demo-maintenance.md`. The route stays closed when nothing is configured. A missing
secret, a secret under 32 characters and the `.env.example` placeholder all refuse every call. The header is compared
in constant time after SHA-256 hashing, and every refusal gets the same empty 401. No request input reaches the
database: the purge picks rows only by `expiresAt` from the server clock, so no caller can aim it at a live demo. I
found nothing blocking.

## Findings

No findings.

## Working well

- `checkMaintenanceAuth` hashes both sides before `timingSafeEqual`. The comparison takes the same time whatever the
  length, and nothing is trimmed. The route reads no body or query, so the only attacker input is the header.
- Defence in depth on the deploy side. The app binds to 127.0.0.1 (`HOSTNAME` in the PM2 entry) and the nginx `^~`
  block allows only loopback (the vhost has no `real_ip` trust, so `$remote_addr` can't be spoofed through Cloudflare).
  The secret sits in a `600` header file passed with `curl -H @file`, so it never shows up in `ps` or the crontab.
  Logs hold only counts, demo session ids and the refusal reason, never the header, the secret or any visitor data.
