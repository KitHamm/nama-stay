import { describe, expect, it, vi } from "vitest";

vi.mock("next-auth", () => ({ CredentialsSignin: class CredentialsSignin extends Error {} }));

const { signInNotice } = await import("@/lib/auth/sign-in-notice");

describe("signInNotice", () => {
	it("says the demo expired", () => {
		expect(signInNotice({ expired: "1" })?.title).toBe("Your demo account has expired. Create a new one.");
	});

	it("says too many attempts for the throttle code", () => {
		expect(signInNotice({ error: "CredentialsSignin", code: "too_many_attempts" })?.title).toBe(
			"Too many attempts, try again in a few minutes.",
		);
	});

	it("gives the generic message for any other credentials error", () => {
		const notice = signInNotice({ error: "CredentialsSignin" });
		expect(notice?.tone).toBe("error");
		expect(notice?.title).toMatch(/don't match a demo account/);
	});

	it("asks for the right role", () => {
		expect(signInNotice({ need: "admin" })?.title).toBe("Sign in as a studio admin to see that page.");
		expect(signInNotice({ need: "owner" })?.title).toBe("Sign in as a dog owner to see that page.");
	});

	it("lets expired win over the other notices", () => {
		expect(signInNotice({ expired: "1", error: "CredentialsSignin", need: "admin" })?.title).toMatch(/expired/);
	});

	it("shows nothing otherwise", () => {
		expect(signInNotice({})).toBeNull();
		expect(signInNotice({ need: "other", expired: "0" })).toBeNull();
	});
});
