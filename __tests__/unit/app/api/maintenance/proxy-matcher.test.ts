import { describe, expect, it, vi } from "vitest";

vi.mock("next-auth", () => ({ default: () => ({ auth: () => undefined }) }));
vi.mock("@/auth.config", () => ({ authConfig: {} }));

const { config } = await import("@/proxy");

function matches(path: string): boolean {
	const entry = config.matcher[0];
	return new RegExp(`^${entry.source}$`).test(path);
}

describe("proxy matcher", () => {
	it("no longer matches the maintenance purge route", () => {
		expect(matches("/api/maintenance/purge-demos")).toBe(false);
	});

	it.each(["/", "/admin", "/admin/timetable", "/account", "/account/dogs", "/dogs", "/classes", "/sign-in"])(
		"still matches %s",
		(path) => {
			expect(matches(path)).toBe(true);
		},
	);

	it.each(["/api/auth/session", "/_next/static/x.js", "/favicon.ico"])("still excludes %s", (path) => {
		expect(matches(path)).toBe(false);
	});
});
