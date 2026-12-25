# Shared packages and template updates

## GitHub Packages (`@kithamm/*`)

Root `.npmrc` (committed; no literal credentials in the repo):

```
@kithamm:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${NODE_AUTH_TOKEN}
```

The token comes from the `NODE_AUTH_TOKEN` environment variable, which must be set for installs to work. Locally,
put a classic PAT with `read:packages` in a gitignored `.env` and load it with `set -a; source .env; set +a`. CI
uses the `GH_PACKAGES_TOKEN` secret as `NODE_AUTH_TOKEN` (the workflow templates already do this). Release changes
to these packages from their own repos, then bump the version range here.

## Updating project-kit templates

`npx @kithamm/project-kit@latest update` refreshes template files (always write `@latest`: a bare `npx` can reuse an older cached copy), but some releases also need edits in the project's own
files (package.json scripts, `.gitignore`, server config). Those are listed as **Migrate** steps in
`docs/project-kit-changelog.md`. After every update, run `npx @kithamm/project-kit@latest changelog`: it prints only the
entries not yet applied (for templates this project uses). Apply each step, run its **Verify** check, then run
`npx @kithamm/project-kit@latest changelog --done`. Agents: use `/kit:project-kit-update`, which does all of this, and never edit
`.project-kit.json` by hand.
