import { describe, expect, it } from "vitest";
import { footerAccountLinks, isCurrentPath, navFor } from "@/lib/site/navigation";

const hrefs = (links: readonly { href: string }[]) => links.map((l) => l.href);

describe("navFor", () => {
	it("gives a signed-out visitor Classes, Instructors and FAQ", () => {
		expect(navFor(null).map((l) => l.label)).toEqual(["Classes", "Instructors", "FAQ"]);
	});
	it("gives an owner the guest links plus My account", () => {
		expect(navFor("OWNER").map((l) => l.label)).toEqual(["Classes", "Instructors", "FAQ", "My account"]);
		expect(hrefs(navFor("OWNER"))).toContain("/account");
	});
	it("gives an admin Studio admin and a link back to the public site", () => {
		expect(navFor("ADMIN")).toEqual([
			{ label: "Studio admin", href: "/admin" },
			{ label: "Public site", href: "/" },
		]);
	});
	it.each([null, "OWNER", "ADMIN"] as const)("never links an unbuilt page for %s", (role) => {
		const text = navFor(role)
			.map((l) => `${l.label} ${l.href}`.toLowerCase())
			.join(" ");
		for (const word of ["timetable", "contact", "dogs", "inbox", "schedule", "gallery"]) expect(text).not.toContain(word);
	});
});

describe("footerAccountLinks", () => {
	it("starts with Sign in for a visitor", () => {
		expect(hrefs(footerAccountLinks(null))).toEqual(["/sign-in", "/demo-notice", "/accessibility"]);
	});
	it("starts with My account for an owner", () => {
		expect(hrefs(footerAccountLinks("OWNER"))).toEqual(["/account", "/demo-notice", "/accessibility"]);
	});
	it("starts with Studio admin for an admin", () => {
		expect(hrefs(footerAccountLinks("ADMIN"))).toEqual(["/admin", "/demo-notice", "/accessibility"]);
	});
});

describe("isCurrentPath", () => {
	it("matches the exact path", () => expect(isCurrentPath("/classes", "/classes")).toBe(true));
	it("matches a child path", () => expect(isCurrentPath("/classes/puppy-flow", "/classes")).toBe(true));
	it("does not match a path that merely starts with the same letters", () =>
		expect(isCurrentPath("/classes-extra", "/classes")).toBe(false));
	it("matches / only exactly", () => {
		expect(isCurrentPath("/", "/")).toBe(true);
		expect(isCurrentPath("/faq", "/")).toBe(false);
	});
	it("is false for a null pathname", () => expect(isCurrentPath(null, "/classes")).toBe(false));
});
