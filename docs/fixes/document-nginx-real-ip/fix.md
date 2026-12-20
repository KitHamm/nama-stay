# Document the nginx real_ip set-up for Cloudflare

Release: v0.2.0 R2

## Problem

The site is served through Cloudflare's proxy. The per-IP limits (demo creation, sign-in lockout, role switch, contact
sends) key on the visitor IP from `getClientIp`, which reads `X-Real-IP`. The repo's deploy docs and
`deploy/nginx-vhost.conf` set `X-Real-IP $remote_addr` and say nothing about restoring the visitor address, so anyone
following the docs would key every limit on Cloudflare's edge address, shared by many visitors. The production nginx
already has `real_ip` set up; it is just not written down in the repo.

## Cause

`docs/deployment.md` (one-time server set-up, steps 1 to 6) has no step for `real_ip`, and the proxy header lines in
`deploy/nginx-vhost.conf:61` rely on it without saying so. `lib/auth/client-ip.ts:8` trusts `X-Real-IP` as "the visitor's
IP as nginx saw it".

## Change

Documentation only, in `docs/deployment.md`. No code, config or server change; `deploy/` is kit-managed and is left
alone.

Add a step 7 to the one-time server set-up:

> 7. Restore the visitor IP behind Cloudflare. In the nginx `http` block (or the vhost), add `set_real_ip_from` for each
>    of Cloudflare's published ranges (https://www.cloudflare.com/ips/) and `real_ip_header CF-Connecting-IP;`. Without
>    it `$remote_addr`, and so `X-Real-IP`, is Cloudflare's edge address, and every per-IP limit is shared by all
>    visitors on that edge. Refresh the ranges when Cloudflare changes them.

Kit's live config is the source of truth for the exact directives: if it differs (another header, extra trusted
ranges), the wording follows it.

## Regression test

None possible: the change is a documentation note and touches no code. The existing `getClientIp` tests are unchanged.

## Checklist

- [ ] 1. Add step 7 (restore the visitor IP behind Cloudflare) to the one-time server set-up in `docs/deployment.md`.
