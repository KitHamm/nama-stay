# Project standards

The rules this project follows, one file per topic. Where the code differs from them, the standards win.

Read [standards/core.md](standards/core.md) before any work, then only the files for what you are touching. Check the
whole project, or set it up, and you read them all.

- [standards/core.md](standards/core.md): always: the rules, stack, naming, TypeScript and code style
- [standards/nextjs.md](standards/nextjs.md): writing pages, components or config
- [standards/server.md](standards/server.md): Server Actions, API routes, IPC or anything talking to a server
- [standards/environment.md](standards/environment.md): env vars and running the app locally
- [standards/testing.md](standards/testing.md): writing or running tests and checks
- [standards/git.md](standards/git.md): branching and committing
- [standards/pr-flow.md](standards/pr-flow.md): opening a pull request or releasing
- [standards/deployment.md](standards/deployment.md): building, deploying or releasing
- [standards/packages.md](standards/packages.md): the shared @kithamm packages, or updating project-kit templates
- [standards/ui.md](standards/ui.md): anything visible: tokens, components, accessibility
- [standards/docs.md](standards/docs.md): writing CLAUDE.md, README or docs/
- [standards/new-project.md](standards/new-project.md): setting up the project
- [standards/workflow.md](standards/workflow.md): working through the feature workflow
- [standards/single-app.md](standards/single-app.md): where files go
- [standards/database.md](standards/database.md): the schema, queries, migrations, integration tests and local Postgres
- [standards/auth.md](standards/auth.md): sign-in, sessions, the DAL or anything protected
- [standards/installable.md](standards/installable.md): the manifest, service worker or push
- [standards/uploads.md](standards/uploads.md): uploading or showing images and video
- [standards/uploads-local.md](standards/uploads-local.md): where uploads live, and private files
- [standards/design.md](standards/design.md): working from a design (Claude Design or Figma)
- [standards/seo.md](standards/seo.md): public pages: metadata, sitemap and structured data

This index and the files are written by project-kit for this project: don't edit them. Add or drop an option with
`npx @kithamm/project-kit@latest add <option>` or `remove <option>`.
