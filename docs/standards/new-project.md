# New project checklist

Do these in order. Ask the user only for the choices marked ▶. With the `kit` plugin, `/kit:new-project` asks the ▶
choices as part of its project grill, writes `docs/project-description.md`, `docs/feature-list.md` and
`docs/designer-prompt.md`, runs the kit's init, and can then run the steps after this one.

1. ▶ Confirm: project name; standard or monorepo; which options it has (database, sign-in and with which provider,
   uploads on the server or in Spaces, private files, installable web app, designs, public pages that need SEO);
   local domain and dev port; server hostname(s).
2. `npx create-next-app` (TypeScript, App Router, Tailwind, ESLint, **no `src/`**, `@/*` alias). Use the versions
   in `core.md`: it still installs an older `typescript` and `@types/node`, so set those two (Vitest won't install beside
   the old one). Read `node_modules/next/dist/docs/` for anything unfamiliar.
3. `next.config.ts` per `nextjs.md`: `output: "standalone"`, `allowedDevOrigins: ["<local domain>"]`,
   `devIndicators: false`, the security headers. Add the domain to the Windows hosts file note in `docs/` / `CLAUDE.md`.
4. `tsconfig.json` `strict: true`; ensure ESLint extends `core-web-vitals` + `typescript`. Add `checks`,
   `test`, `test:silent`, `test:integration`, `test:integration:silent` scripts (`testing.md`). Copy `templates/config/.prettierrc.json`, `.prettierignore` and
   `.editorconfig`, install `prettier` as a devDependency, and add `format` / `format:check` scripts.
5. `.gitignore`: the baseline block in `git.md` (env files, `uploads/`, `dist/`, `test-results/`, `generated/`, the deploy secrets file,
   `ecosystem.config.js`, `.claude/` except `settings.json`, `release-review-checklist.md`, reviews and
   standards-checks, and the workflow's generated `docs/project-tracker.md`).
6. Set up each option the project has: the "Setting it up" section of its file, database first.
7. Install `@kithamm/action-response` and `@kithamm/logger` (any project with Server Actions or a database); add the root
   `.npmrc`; add `lib/to-error.ts`, `instrumentation.ts` and `app/api/health/route.ts` (`deployment.md`).
8. Tests: Vitest + Testing Library + jsdom; `vitest.config.mts`; `__tests__/` with `setup.ts` and a `unit/`
   mirror. With a database, add the integration config and `test-utils`.
   Accessibility: `project-kit add a11y` (`init` offers it), then what it prints, and list the public pages in
   `__tests__/a11y/pages.spec.ts` (`testing.md`).
9. Run `project-kit init` (or `add app-scripts`, `add db-scripts`, `add-app-scripts <app>`), create
    `.deploy.env` from the example in each scripts folder and fill it in (never edit the scripts), add the
    package.json scripts (see the scripts README).
10. Install the PR gate (`project-kit add pr-gate`, which also installs the `Branch Guard` and `PR Guard` workflows), fill
    in `scripts/pr-gate.config.sh` (with `PR_REVIEWER` set to your own GitHub login, and the integration tests step deleted if there are none; the accessibility step needs step 8), and apply the rulesets
    (`bash scripts/apply-rulesets.sh`, see `docs/branch-protection.md`).
11. `.env.example` + `.env.local`. Write `CLAUDE.md` (with `@AGENTS.md`), `docs/README.md`,
    `docs/engineering-conventions.md`, `docs/deployment.md`.
12. Server (tell the user, don't do it): create `/var/www/<app>`; add the PM2 entry
    (`templates/config/ecosystem.config.example.js`) to the server's ecosystem file; add the nginx vhost
    (`templates/config/nginx-vhost.conf`) and run certbot for TLS (`-d <host> -d www.<host>` on the main domain, `-d <host>` for subdomain apps); create the Postgres role and database; create
    the uploads directory and keep its nginx `/uploads/` location if uploads are used. Once it is live, everything in
    "Running in production" (`deployment.md`).
13. Branches `main` and `dev` exist.
