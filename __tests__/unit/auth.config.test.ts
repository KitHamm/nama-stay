import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next-auth", () => ({ CredentialsSignin: class CredentialsSignin extends Error {} }));

const { authConfig } = await import("@/auth.config");

type AuthorizedArgs = {
	auth: { user?: { role: string }; demoExpired?: boolean } | null;
	request: { nextUrl: URL; url: string };
};
const authorized = authConfig.callbacks.authorized as unknown as (args: AuthorizedArgs) => boolean | Response;

const call = (path: string, auth: AuthorizedArgs["auth"]) => {
	const url = `http://nama-stay.local${path}`;
	return authorized({ auth, request: { nextUrl: new URL(url), url } });
};
const location = (result: boolean | Response) => {
	expect(result).toBeInstanceOf(Response);
	const header = (result as Response).headers.get("location") ?? "";
	return new URL(header);
};

describe("proxy authorized callback", () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});
	afterEach(() => {
		vi.useRealTimers();
	});

	it.each(["/", "/sign-in", "/classes", "/api/auth/session"])("leaves public path %s open when signed out", (path) => {
		expect(call(path, null)).toBe(true);
	});

	it.each(["/dogs", "/dogs/new", "/dogs/abc/edit"])("sends a signed-out visitor on %s to sign-in with that page as next", (path) => {
		const url = location(call(path, null));
		expect(url.pathname).toBe("/sign-in");
		expect(url.searchParams.get("need")).toBe("owner");
		expect(url.searchParams.get("next")).toBe(path);
	});

	it("lets a signed-in owner open /dogs", () => {
		expect(call("/dogs", { user: { role: "OWNER" } })).toBe(true);
	});

	it("sends an expired demo on /dogs to the expired sign-in", () => {
		expect(location(call("/dogs", { demoExpired: true })).searchParams.get("expired")).toBe("1");
	});

	it("sends a signed-out visitor on /account to sign-in with the owner notice and the way back", () => {
		const url = location(call("/account/dogs?x=1", null));
		expect(url.pathname).toBe("/sign-in");
		expect(url.searchParams.get("need")).toBe("owner");
		expect(url.searchParams.get("next")).toBe("/account/dogs?x=1");
	});

	it("sends a signed-out visitor on /admin/... to sign-in with the admin notice", () => {
		const url = location(call("/admin/timetable", null));
		expect(url.searchParams.get("need")).toBe("admin");
		expect(url.searchParams.get("next")).toBe("/admin/timetable");
	});

	it("sends an expired visitor to /sign-in?expired=1", () => {
		const url = location(call("/account", { demoExpired: true }));
		expect(url.pathname).toBe("/sign-in");
		expect(url.searchParams.get("expired")).toBe("1");
	});

	it("lets a signed-in visitor through", () => {
		expect(call("/admin", { user: { role: "ADMIN" } })).toBe(true);
	});
});

describe("proxy authorized callback for the inbox", () => {
	it.each(["/inbox", "/inbox/abc123"])(
		"sends a signed-out visitor on %s to sign-in with that page as next and no role notice",
		(path) => {
			const url = location(call(path, null));
			expect(url.pathname).toBe("/sign-in");
			expect(url.searchParams.get("next")).toBe(path);
			expect(url.searchParams.has("need")).toBe(false);
		},
	);

	it("sends an expired visitor on /inbox to the expired sign-in", () => {
		expect(location(call("/inbox", { demoExpired: true })).searchParams.get("expired")).toBe("1");
	});

	it.each(["OWNER", "ADMIN"])("lets a signed-in %s open /inbox and a message", (role) => {
		expect(call("/inbox", { user: { role } })).toBe(true);
		expect(call("/inbox/abc123", { user: { role } })).toBe(true);
	});

	it("does not treat look-alike public paths as the inbox", () => {
		expect(call("/inboxes", null)).toBe(true);
		expect(call("/classes/inbox", null)).toBe(true);
	});
});

describe("config", () => {
	it("uses /sign-in and a one-day JWT session", () => {
		expect(authConfig.pages.signIn).toBe("/sign-in");
		expect(authConfig.session).toMatchObject({ strategy: "jwt", maxAge: 86400 });
	});
});
