// Prisma config template. Lives next to the `prisma/` folder:
//   standard project:  <repo root>/prisma.config.ts
//   monorepo:          packages/db/prisma.config.ts
import { config } from "dotenv";
import { defineConfig } from "prisma/config";

// Which env file holds DATABASE_URL. Change to match the project (".env" or ".env.local").
// `quiet` stops dotenv logging on every prisma command.
config({ path: ".env.local", quiet: true });

export default defineConfig({
	schema: "./prisma/schema.prisma",
	migrations: {
		path: "./prisma/migrations",
		// Seed script (tsx is a devDependency).
		seed: "tsx prisma/seed.ts",
	},
	datasource: {
		// `?? ""` rather than env("DATABASE_URL"): env() throws when the variable is missing, which
		// breaks commands that never connect (`prisma generate` in CI, fresh clones). A command that
		// does connect (migrate, studio) still fails clearly if the URL is empty.
		url: process.env.DATABASE_URL ?? "",
	},
});
