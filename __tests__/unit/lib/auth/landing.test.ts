import { describe, expect, it } from "vitest";
import { needsAnySignIn, requiredRole, roleHome, safeNextPath, signInPath, signInReturnPath } from "@/lib/auth/landing";

describe("roleHome", () => {
	it("sends an owner to /account and an admin to /admin", () => {
		expect(roleHome("OWNER")).toBe("/account");
		expect(roleHome("ADMIN")).toBe("/admin");
	});
});

describe("requiredRole", () => {
	it.each([
		["/admin", "ADMIN"],
		["/admin/timetable", "ADMIN"],
		["/account", "OWNER"],
		["/account/dogs", "OWNER"],
		["/dogs", "OWNER"],
		["/dogs/new", "OWNER"],
		["/dogs/abc/edit", "OWNER"],
		["/dogsled", null],
		["/", null],
		["/sign-in", null],
		["/administrator", null],
		["/accounting", null],
	])("%s needs %s", (path, role) => {
		expect(requiredRole(path)).toBe(role);
	});
});

describe("signInPath", () => {
	it("carries the notice and the way back", () => {
		const url = new URL(signInPath("ADMIN", "/admin/x?a=1"), "http://x.test");
		expect(url.pathname).toBe("/sign-in");
		expect(url.searchParams.get("need")).toBe("admin");
		expect(url.searchParams.get("next")).toBe("/admin/x?a=1");
		expect(new URL(signInPath("OWNER", "/account"), "http://x.test").searchParams.get("need")).toBe("owner");
	});
});

describe("safeNextPath", () => {
	it("returns a same-site path the role may open, with query and hash", () => {
		expect(safeNextPath("/account/dogs?x=1#top", "OWNER")).toBe("/account/dogs?x=1#top");
		expect(safeNextPath("/admin/timetable", "ADMIN")).toBe("/admin/timetable");
		expect(safeNextPath("/classes", "OWNER")).toBe("/classes");
	});

	it("normalises the path", () => {
		expect(safeNextPath("/a/../account", "OWNER")).toBe("/account");
	});

	it("refuses /admin for an owner and /account for an admin", () => {
		expect(safeNextPath("/admin", "OWNER")).toBeNull();
		expect(safeNextPath("/admin/x", "OWNER")).toBeNull();
		expect(safeNextPath("/account", "ADMIN")).toBeNull();
		expect(safeNextPath("/account/x", "ADMIN")).toBeNull();
	});

	it("refuses the dog pages for an admin and allows them for an owner", () => {
		expect(safeNextPath("/dogs", "ADMIN")).toBeNull();
		expect(safeNextPath("/dogs/new", "ADMIN")).toBeNull();
		expect(safeNextPath("/dogs/abc/edit", "ADMIN")).toBeNull();
		expect(safeNextPath("/dogs/new", "OWNER")).toBe("/dogs/new");
	});

	it("refuses a dot-segment route to a path the role may not open", () => {
		expect(safeNextPath("/classes/../admin", "OWNER")).toBeNull();
	});

	it.each([
		["absolute URL", "https://evil.test/account"],
		["protocol-relative", "//evil.test"],
		["backslash host", "/\\evil.test"],
		["encoded backslash tab trick", "/\t/evil.test"],
		["raw newline", "/\n/evil.test"],
		["carriage return", "/\r/evil.test"],
		["raw tab", "/a\tb"],
		["javascript", "javascript:alert(1)"],
		["empty", ""],
		["no leading slash", "account"],
		["sign-in", "/sign-in"],
		["sign-in child", "/sign-in/x"],
		["sign-in with query", "/sign-in?next=/account"],
		["api", "/api/auth/signout"],
		["null char", "/a\u0000b"],
		["delete char", "/a\u007fb"],
	])("refuses %s", (_name, value) => {
		expect(safeNextPath(value, "OWNER")).toBeNull();
	});

	it("refuses non-strings", () => {
		for (const value of [undefined, null, 5, {}, ["/account"]]) expect(safeNextPath(value, "OWNER")).toBeNull();
	});

	it("refuses over 2048 characters and accepts exactly 2048", () => {
		expect(safeNextPath(`/${"a".repeat(2048)}`, "OWNER")).toBeNull();
		expect(safeNextPath(`/${"a".repeat(2047)}`, "OWNER")).not.toBeNull();
	});
});

describe("needsAnySignIn and signInReturnPath", () => {
	it.each(["/inbox", "/inbox/abc"])("treats %s as needing a sign-in of any role", (path) => {
		expect(needsAnySignIn(path)).toBe(true);
		expect(requiredRole(path)).toBeNull();
	});
	it.each(["/", "/inboxes", "/classes/inbox", "/account"])("does not treat %s as the inbox", (path) => {
		expect(needsAnySignIn(path)).toBe(false);
	});
	it("builds a sign-in path with only the way back", () => {
		expect(signInReturnPath("/inbox/x")).toBe("/sign-in?next=%2Finbox%2Fx");
	});
	it("accepts an inbox way back for either role", () => {
		expect(safeNextPath("/inbox/x", "OWNER")).toBe("/inbox/x");
		expect(safeNextPath("/inbox", "ADMIN")).toBe("/inbox");
	});
});
