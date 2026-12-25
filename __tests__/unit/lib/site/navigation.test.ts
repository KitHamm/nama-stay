import { describe, expect, it } from "vitest";
import { FOOTER_STUDIO_LINKS, footerAccountLinks, isCurrentPath, navFor } from "@/lib/site/navigation";

const hrefs = (links: readonly { href: string }[]) => links.map((l) => l.href);

describe("navFor", () => {
	it("gives a signed-out visitor Classes, Timetable, Instructors, Gallery, FAQ and Contact", () => {
		expect(navFor(null).map((l) => l.label)).toEqual(["Classes", "Timetable", "Instructors", "Gallery", "FAQ", "Contact"]);
		expect(navFor(null)[1]).toEqual({ label: "Timetable", href: "/timetable" });
		expect(navFor(null)[3]).toEqual({ label: "Gallery", href: "/gallery" });
	});
	it("keeps Gallery out of the owner and admin nav", () => {
		expect(hrefs(navFor("OWNER"))).not.toContain("/gallery");
		expect(hrefs(navFor("ADMIN"))).not.toContain("/gallery");
	});
	it("gives an owner the guest links plus My dogs after Timetable, Inbox and My account", () => {
		expect(navFor("OWNER").map((l) => l.label)).toEqual([
			"Classes",
			"Timetable",
			"My dogs",
			"Instructors",
			"FAQ",
			"Contact",
			"Inbox",
			"My account",
		]);
		expect(hrefs(navFor("OWNER"))).toContain("/account");
		expect(navFor("OWNER")[2]).toEqual({ label: "My dogs", href: "/dogs" });
	});
	it("puts Inbox just before My account for an owner and never shows it to a signed-out visitor", () => {
		const owner = navFor("OWNER");
		expect(owner[owner.length - 2]).toEqual({ label: "Inbox", href: "/inbox" });
		expect(hrefs(navFor(null))).not.toContain("/inbox");
	});
	it("never shows My dogs to a signed-out visitor or the admin", () => {
		expect(hrefs(navFor(null))).not.toContain("/dogs");
		expect(hrefs(navFor("ADMIN"))).not.toContain("/dogs");
	});
	it("never links the timetable in the admin nav", () => {
		expect(hrefs(navFor("ADMIN"))).not.toContain("/timetable");
	});
	it("lists Timetable straight after Classes in the footer Studio column", () => {
		expect(hrefs(FOOTER_STUDIO_LINKS)).toEqual(["/classes", "/timetable", "/instructors", "/gallery", "/faq", "/contact"]);
	});
	it("puts Contact straight after FAQ in the guest nav, the owner nav and the footer, and not in the admin nav", () => {
		for (const links of [navFor(null), navFor("OWNER"), FOOTER_STUDIO_LINKS]) {
			const list = hrefs(links);
			expect(list.indexOf("/contact")).toBe(list.indexOf("/faq") + 1);
		}
		expect(navFor(null).find((l) => l.href === "/contact")?.label).toBe("Contact");
		expect(hrefs(navFor("ADMIN"))).not.toContain("/contact");
	});
	it("gives an admin Timetable, Classes and schedule, Inbox and a link back to the public site", () => {
		expect(navFor("ADMIN")).toEqual([
			{ label: "Timetable", href: "/admin" },
			{ label: "Classes and schedule", href: "/admin/classes" },
			{ label: "Inbox", href: "/inbox" },
			{ label: "Public site", href: "/" },
		]);
	});
	it.each([null, "OWNER", "ADMIN"] as const)("never links an unbuilt page for %s", (role) => {
		const text = navFor(role)
			.map((l) => `${l.label} ${l.href}`.toLowerCase())
			.join(" ");
		// The admin's Classes and schedule page exists now; nobody else has a schedule link. Only signed-out visitors have a
		// Gallery link in the header.
		const unbuilt = role === "ADMIN" ? ["gallery"] : role === "OWNER" ? ["schedule", "gallery"] : ["schedule"];
		for (const word of unbuilt) expect(text).not.toContain(word);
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

describe("currentNavHref", () => {
	const admin = navFor("ADMIN");
	it("picks the longest matching link", async () => {
		const { currentNavHref } = await import("@/lib/site/navigation");
		expect(currentNavHref("/admin", admin)).toBe("/admin");
		expect(currentNavHref("/admin/classes", admin)).toBe("/admin/classes");
		expect(currentNavHref("/admin/sessions/abc", admin)).toBe("/admin");
	});
	it("is null when nothing matches or there is no path", async () => {
		const { currentNavHref } = await import("@/lib/site/navigation");
		expect(currentNavHref("/faq", admin)).toBeNull();
		expect(currentNavHref(null, admin)).toBeNull();
	});
	it("does not treat a sibling prefix as a match", async () => {
		const { currentNavHref } = await import("@/lib/site/navigation");
		expect(currentNavHref("/administrator", admin)).toBeNull();
	});
});
