import { execSync } from "node:child_process";
import { config } from "dotenv";
import pg from "pg";
import { assertTestDatabase, getWorkerCount } from "./env.mts";

config({ path: ".env.local", quiet: true });

function withDatabase(url: string, name: string): string {
	const parsed = new URL(url);
	parsed.pathname = `/${name}`;
	return parsed.toString();
}

// Applies migrations once to the base test database, then clones it once per worker (`<name>_w1_test`, ...).
// The `_test` suffix keeps each clone passing the guard. An advisory lock stops a second run on the same base
// database from dropping this run's clones.
export default async function setup() {
	const baseUrl = assertTestDatabase(process.env.TEST_DATABASE_URL);
	const baseName = new URL(baseUrl).pathname.replace(/^\//, "").replace(/[_-]test$/, "");
	execSync("npx prisma migrate deploy", { env: { ...process.env, DATABASE_URL: baseUrl }, stdio: "ignore" });

	const client = new pg.Client({ connectionString: baseUrl });
	await client.connect();
	const locked = await client.query<{ locked: boolean }>("SELECT pg_try_advisory_lock(727274) AS locked");
	if (!locked.rows[0]?.locked) throw new Error("Another integration test run is using this database.");

	const admin = new pg.Client({ connectionString: withDatabase(baseUrl, "postgres") });
	await admin.connect();
	const clones = Array.from({ length: getWorkerCount() }, (_, i) => `${baseName}_w${i + 1}_test`);
	const stale = await admin.query<{ datname: string }>("SELECT datname FROM pg_database WHERE datname LIKE $1", [
		`${baseName}\\_w%\\_test`,
	]);
	for (const { datname } of stale.rows) await admin.query(`DROP DATABASE IF EXISTS "${datname}" WITH (FORCE)`);
	// A template database can't have other sessions connected, so the base connection is released first.
	await client.query("SELECT pg_advisory_unlock(727274)");
	await client.end();
	for (const name of clones) await admin.query(`CREATE DATABASE "${name}" TEMPLATE "${baseName}_test"`);
	await admin.end();

	return async () => {
		const cleanup = new pg.Client({ connectionString: withDatabase(baseUrl, "postgres") });
		await cleanup.connect();
		for (const name of clones) await cleanup.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
		await cleanup.end();
	};
}
