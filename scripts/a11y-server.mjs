// Starts the app for the accessibility check (playwright.config.ts runs it as its webServer). It gets a database of its
// own on postgres_test, recreated and migrated on every run, so the dev data and the integration tests' clones of
// nama_stay_test are never touched. A production build is served, so axe sees what visitors get, on port 3100, clear
// of the dev server on 3000.
import { execSync, spawn } from "node:child_process";
import { config } from "dotenv";
import pg from "pg";

config({ path: ".env.local", quiet: true });

const PORT = "3100";
const LOCAL_HOSTS = ["localhost", "127.0.0.1", "::1", "[::1]"];

const base = process.env.TEST_DATABASE_URL;
if (!base) throw new Error("TEST_DATABASE_URL is not set (see .env.example).");
const baseUrl = new URL(base);
// The database is dropped on every run, so only ever a local one.
if (!LOCAL_HOSTS.includes(baseUrl.hostname)) throw new Error("Refusing to use a non-local database for the accessibility check.");
const name = `${baseUrl.pathname.replace(/^\//, "").replace(/[_-]test$/, "")}_a11y_test`;
const databaseUrl = new URL(base);
databaseUrl.pathname = `/${name}`;
const adminUrl = new URL(base);
adminUrl.pathname = "/postgres";

const admin = new pg.Client({ connectionString: adminUrl.toString() });
await admin.connect();
await admin.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
await admin.query(`CREATE DATABASE "${name}"`);
await admin.end();

const env = { ...process.env, DATABASE_URL: databaseUrl.toString() };
execSync("npx prisma migrate deploy", { env, stdio: "ignore" });
execSync("npx next build", { env, stdio: "inherit" });
// next start warns that standalone output prefers server.js; it still serves the build, which is all the check needs.
const server = spawn("npx", ["next", "start", "-p", PORT], { env, stdio: "inherit" });
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => server.kill(signal));
server.on("exit", (code) => process.exit(code ?? 0));
