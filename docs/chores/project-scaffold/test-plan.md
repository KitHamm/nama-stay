Tests written up to: 84f7e8c5752a07d7da52c102ffac6d5eef5f38c9

## Covered
- authorize: right login returns user without hash, email trimmed and lowercased, wrong password, unknown email (dummy-hash compare), bad input incl. 254/128 length caps - `__tests__/unit/lib/auth/authorize.test.ts` (unit)
- jwt: sign-in fills token, no DB call inside 5 minutes, role refresh after interval, deleted user returns null, token without user id or role returns null - `__tests__/unit/auth.test.ts` (unit)
- session: copies id and role; token without them returns no user and never throws - `__tests__/unit/auth.test.ts` (unit)
- DAL no-session, wrong-role, admin and redirect paths, without the unused Prisma mock - `__tests__/unit/lib/dal/index.test.ts` (unit)

## Not covered
- Protected-path matching in auth.config.ts (`/accounting` not protected) - not tested here; a unit test of `authorized` could be added
- Real sign-out end to end through Auth.js - needs the e2e journey, left for demo-auth

## Failing on purpose
- none
