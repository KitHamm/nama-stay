# Documentation in each project

- **`CLAUDE.md`** at the root: what the project is, tech stack, project state, commands, conventions that are
  specific to the project, and links into `docs/`. It starts with `@AGENTS.md` (the Next.js block written by
  `next dev`). In a monorepo each app may have its own `CLAUDE.md` with `@AGENTS.md`.
- Reference this standards file from the project's `CLAUDE.md`, and record project-specific decisions there
  (auth provider, any approved exception to these rules).
- **`docs/`** holds: a `README.md` index, `engineering-conventions.md` (tooling gotchas and decisions as they
  are found), `deployment.md` (what the hosting means for code), and for larger builds a data-model doc. Update them
  in the same change as the code.
- Projects using the feature workflow (`workflow.md`) also have `docs/project-description.md`, `docs/feature-list.md` and
  `docs/designer-prompt.md`, a folder per feature in `docs/features/` and per fix in `docs/fixes/`, and the generated,
  gitignored `docs/project-tracker.md`.
- `README.md` is the project's front page: what it is, its stack, running it locally, the plan (MVP, v1, v2), a project
  tracker table and the project's token usage and cost. `/kit:write-readme` writes it, and `/kit:create-pr` refreshes the
  sections between its `<!-- kit:... -->` markers, so don't edit those by hand; everything else in it is yours.
- `.env.example` is documentation too — keep it complete.
