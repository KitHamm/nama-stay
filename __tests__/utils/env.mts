const DEFAULT_WORKERS = 2;
const MAX_WORKERS = 8;

// One database clone is made per worker, so this number must match what global setup creates.
export function getWorkerCount(): number {
	const fromEnv = Number(process.env.TEST_WORKERS);
	if (Number.isInteger(fromEnv) && fromEnv > 0) return Math.min(MAX_WORKERS, fromEnv);
	return DEFAULT_WORKERS;
}

// Tests truncate every table, so refuse to run against anything that isn't clearly a local test database.
export function assertTestDatabase(url: string | undefined): string {
	if (!url) throw new Error("TEST_DATABASE_URL is not set.");
	const parsed = new URL(url);
	const name = parsed.pathname.replace(/^\//, "");
	if (!/[_-]test$/.test(name))
		throw new Error(`Refusing to run integration tests against "${name}": the name must end in _test or -test.`);
	const local = ["localhost", "127.0.0.1", "::1", "[::1]"].includes(parsed.hostname);
	if (!local && process.env.CI !== "true") throw new Error("Refusing to run integration tests against a non-local database.");
	return url;
}
