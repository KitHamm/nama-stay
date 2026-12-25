Reviewer: security
Reviewed commit: 3b47bf860fcaa7eac46986c4073b4468dd42ecb6
Scope: re-review since c40c087897c9bfd0d90b7f8a8518f98cecd819d3
Blocking: 0
Advisory: 1

# Security review: update project-kit to 0.50.0, round 2

## Summary

Since round 1 only `docs/deployment.md` and the item's own workflow files have changed; there is no code change. The
new set-up step 9 in `docs/deployment.md` fixes the blocking finding by leaving this database out of the nightly backup.
One advisory remains: DigitalOcean's whole-Droplet backups, if they are on, would keep the same data. I read
`deploy/server-backup.sh` only to confirm the fix works, and did not review the kit-managed deploy scripts.

## Previous findings

- The nightly backup keeps demo data for weeks after the site says it is deleted: **Fixed**. Step 9 adds the database to
  `SKIP_DATABASES` before the first deploy, and step 8 of `chore.md` says the same. By reading the script, I confirmed
  that `deploy/server-backup.sh` skips a listed database before dumping it, so nothing reaches the server's dump folder
  or the off-site copy. The remaining `roles.sql` dump holds database roles, not visitor data.

## Findings

### [ADVISORY] Whole-Droplet backups would also keep expired demo data

**File:** `docs/deployment.md:L36`
**Area:** docs
**Criterion:** Security
**Impact:** Tiny: one or two sentences in one document
**Decision:** Kit must decide whether this Droplet uses DigitalOcean's own backups, and if so whether to turn them off, move this database elsewhere or state their retention in the demo notice

`SKIP_DATABASES` only affects `server-backup.sh`. DigitalOcean's Droplet backups copy the whole disk, including
Postgres's files, so they would keep contact-form messages and IP hashes past the 24 hours promised in
`app/demo-notice/page.tsx`. `deploy/droplet-hardening.md` leaves them out of the set-up but calls them "worth adding", so
they could be switched on later without anyone connecting the two. This is advisory because the documented set-up does
not turn them on, and I can't tell from the repository whether this Droplet has them.

Suggested fix, if they are to stay off, at the end of step 9:

```md
DigitalOcean's own Droplet backups copy the whole disk, this database included, so leave them off while the demo notice
makes that promise.
```

## Working well

- Step 9 gives the reason as well as the setting, so nobody later mistakes the missing backup for an oversight.
- It says to do this before the first deploy and to keep names already listed, so no dump of visitor data is taken first
  and other sites' exclusions survive.
