import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => {
	class CredentialsSignin extends Error {
		code = "credentials";
	}
	return {
		CredentialsSignin,
		signIn: vi.fn(),
		signOut: vi.fn(),
		auth: vi.fn(),
		headers: vi.fn(),
		findUnique: vi.fn(),
		isSignInThrottled: vi.fn(),
		createDemoSession: vi.fn(),
	};
});
vi.mock("server-only", () => ({}));
vi.mock("next-auth", () => ({ CredentialsSignin: m.CredentialsSignin }));
vi.mock("@/auth", () => ({ signIn: m.signIn, signOut: m.signOut, auth: m.auth }));
vi.mock("next/headers", () => ({ headers: m.headers }));
vi.mock("next/navigation", () => ({
	redirect: (to: string) => {
		throw new Error(`REDIRECT:${to}`);
	},
}));
vi.mock("@kithamm/logger", () => ({ createLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }) }));
vi.mock("@/lib/prisma", () => ({ prisma: { user: { findUnique: m.findUnique } } }));
vi.mock("@/lib/auth/login-throttle", () => ({ isSignInThrottled: m.isSignInThrottled }));
vi.mock("@/lib/demo/create-demo-session", () => ({ createDemoSession: m.createDemoSession }));

const { createDemoAccount, signInWithPassword, signOutAction, switchDemoRole } = await import("@/app/actions/auth");
const { TooManyAttempts } = await import("@/lib/auth/errors");

const form = (values: Record<string, string>) => {
	const data = new FormData();
	for (const [key, value] of Object.entries(values)) data.set(key, value);
	return data;
};
const redirectOf = async (promise: Promise<unknown>) => {
	try {
		await promise;
	} catch (error) {
		return (error as Error).message;
	}
	return "no redirect";
};

beforeEach(() => {
	vi.clearAllMocks();
	vi.stubEnv("AUTH_SECRET", "test-secret");
	m.headers.mockResolvedValue(new Headers({ "x-real-ip": "203.0.113.1" }));
	m.isSignInThrottled.mockResolvedValue(false);
	m.signIn.mockResolvedValue(undefined);
});

describe("signInWithPassword", () => {
	it("gives the design's field errors for an empty form", async () => {
		const result = await signInWithPassword(undefined, form({ email: "", password: "" }));
		expect(result).toMatchObject({
			ok: false,
			fields: { email: "Enter your email address.", password: "Enter your password." },
		});
		expect(m.signIn).not.toHaveBeenCalled();
	});

	it("rejects a malformed email", async () => {
		const result = await signInWithPassword(undefined, form({ email: "nope", password: "x" }));
		expect(result).toMatchObject({ ok: false, fields: { email: "Enter an email address in the form name@example.com." } });
	});

	it("rejects an empty password only", async () => {
		const result = await signInWithPassword(undefined, form({ email: "a@b.co", password: "" }));
		expect(result).toMatchObject({ ok: false, fields: { password: "Enter your password." } });
	});

	it("accepts a 1-character password", async () => {
		m.findUnique.mockResolvedValue({ id: "u1", role: "OWNER" });
		expect(await redirectOf(signInWithPassword(undefined, form({ email: "a@b.co", password: "x" })))).toBe("REDIRECT:/account");
	});

	it("gives one generic message for a wrong login", async () => {
		m.signIn.mockRejectedValue(new m.CredentialsSignin());
		const result = await signInWithPassword(undefined, form({ email: "a@b.co", password: "bad" }));
		expect(result).toMatchObject({
			ok: false,
			message: "That email and password don't match a demo account. Check them, or create a new demo account.",
		});
	});

	it("shows Too many attempts when authorize throws the throttle error", async () => {
		m.signIn.mockRejectedValue(new TooManyAttempts());
		const result = await signInWithPassword(undefined, form({ email: "a@b.co", password: "pw" }));
		expect(result).toMatchObject({ ok: false, message: "Too many attempts, try again in a few minutes." });
	});

	it("returns a server error for an unexpected failure", async () => {
		m.signIn.mockRejectedValue(new Error("db down"));
		const result = await signInWithPassword(undefined, form({ email: "a@b.co", password: "pw" }));
		expect(result).toMatchObject({ ok: false, message: "Something went wrong. Try again." });
	});

	it("trims and lowercases the email before signing in", async () => {
		m.findUnique.mockResolvedValue({ id: "u1", role: "OWNER" });
		await redirectOf(signInWithPassword(undefined, form({ email: "  A@B.Co ", password: "pw" })));
		expect(m.signIn).toHaveBeenCalledWith("credentials", { email: "a@b.co", password: "pw", redirect: false });
	});

	it("sends an owner to /account and an admin to /admin", async () => {
		m.findUnique.mockResolvedValue({ id: "u1", role: "OWNER" });
		expect(await redirectOf(signInWithPassword(undefined, form({ email: "a@b.co", password: "pw" })))).toBe("REDIRECT:/account");
		m.findUnique.mockResolvedValue({ id: "u2", role: "ADMIN" });
		expect(await redirectOf(signInWithPassword(undefined, form({ email: "a@b.co", password: "pw" })))).toBe("REDIRECT:/admin");
	});

	it("returns to a safe next path the role may open", async () => {
		m.findUnique.mockResolvedValue({ id: "u2", role: "ADMIN" });
		const data = form({ email: "a@b.co", password: "pw", next: "/admin/timetable" });
		expect(await redirectOf(signInWithPassword(undefined, data))).toBe("REDIRECT:/admin/timetable");
	});

	it.each(["/admin", "https://evil.test", "//evil.test", "/\\evil.test", "/sign-in"])(
		"ignores unsafe or forbidden next %s for an owner",
		async (next) => {
			m.findUnique.mockResolvedValue({ id: "u1", role: "OWNER" });
			const data = form({ email: "a@b.co", password: "pw", next });
			expect(await redirectOf(signInWithPassword(undefined, data))).toBe("REDIRECT:/account");
		},
	);
});

describe("createDemoAccount", () => {
	const credentials = { ownerEmail: "owner.x@nama-stay.demo", adminEmail: "admin.x@nama-stay.demo", password: "pw-secret" };

	it("returns the credentials and signs the owner in", async () => {
		m.createDemoSession.mockResolvedValue({ status: "created", demoSessionId: "d1", credentials });
		const result = await createDemoAccount();
		expect(result).toMatchObject({ ok: true, payload: credentials });
		expect(m.signIn).toHaveBeenCalledWith("credentials", { email: credentials.ownerEmail, password: "pw-secret", redirect: false });
	});

	it("passes only a hash of the IP to the creation", async () => {
		m.createDemoSession.mockResolvedValue({ status: "created", demoSessionId: "d1", credentials });
		await createDemoAccount();
		const ipHash = m.createDemoSession.mock.calls[0][0] as string;
		expect(ipHash).not.toContain("203.0.113.1");
		expect(ipHash).toMatch(/^[0-9a-f]{64}$/);
	});

	it("says how many minutes when the hourly limit is hit", async () => {
		m.createDemoSession.mockResolvedValue({ status: "rate-limited", retryInMinutes: 17 });
		const result = await createDemoAccount();
		expect(result).toMatchObject({
			ok: false,
			message: "You've created several demo accounts recently. Try again in about 17 minutes, or sign in with one you already have.",
		});
		expect(m.signIn).not.toHaveBeenCalled();
	});

	it("says the studio is full when the cap is hit", async () => {
		m.createDemoSession.mockResolvedValue({ status: "full" });
		const result = await createDemoAccount();
		expect(result).toMatchObject({ ok: false, message: "The studio is fully booked with demo visitors right now. Try again soon." });
		expect(m.signIn).not.toHaveBeenCalled();
	});

	it("refuses with Too many attempts, creating nothing, when the IP is sign-in throttled", async () => {
		m.isSignInThrottled.mockResolvedValue(true);
		const result = await createDemoAccount();
		expect(result).toMatchObject({ ok: false, message: "Too many attempts, try again in a few minutes." });
		expect(m.createDemoSession).not.toHaveBeenCalled();
	});

	it("returns a server error and never the password when creation throws", async () => {
		m.createDemoSession.mockRejectedValue(new Error("db down"));
		const result = await createDemoAccount();
		expect(result).toMatchObject({ ok: false, message: "Something went wrong. Try again." });
		expect(JSON.stringify(result)).not.toContain("password");
	});

	it("returns a server error, creating nothing, when the sign-in throttle check fails", async () => {
		m.isSignInThrottled.mockRejectedValue(new Error("db down"));
		const result = await createDemoAccount();
		expect(result).toMatchObject({ ok: false, message: "Something went wrong. Try again." });
		expect(m.createDemoSession).not.toHaveBeenCalled();
	});

	it("returns a server error when the owner can't be signed in", async () => {
		m.createDemoSession.mockResolvedValue({ status: "created", demoSessionId: "d1", credentials });
		m.signIn.mockRejectedValue(new Error("boom"));
		const result = await createDemoAccount();
		expect(result).toMatchObject({ ok: false });
		expect(JSON.stringify(result)).not.toContain("pw-secret");
	});
});

describe("switchDemoRole", () => {
	it("refuses a signed-out visitor without signing in", async () => {
		m.auth.mockResolvedValue(null);
		expect(await switchDemoRole()).toMatchObject({ ok: false, code: "NOT_AUTHORIZED" });
		expect(m.signIn).not.toHaveBeenCalled();
	});

	it("sends an expired visitor to the expired sign-in", async () => {
		m.auth.mockResolvedValue({ expires: "x", demoExpired: true });
		expect(await redirectOf(switchDemoRole())).toBe("REDIRECT:/sign-in?expired=1");
		expect(m.signIn).not.toHaveBeenCalled();
	});

	it("switches an owner to the admin home and an admin to the owner home, ignoring any input", async () => {
		m.auth.mockResolvedValue({ user: { id: "o1", role: "OWNER", demoSessionId: "d1" } });
		expect(await redirectOf(switchDemoRole())).toBe("REDIRECT:/admin");
		expect(m.signIn).toHaveBeenCalledWith("demo-switch", { redirect: false });
		m.auth.mockResolvedValue({ user: { id: "a1", role: "ADMIN", demoSessionId: "d1" } });
		expect(await redirectOf(switchDemoRole())).toBe("REDIRECT:/account");
	});

	it("returns Too many attempts when throttled", async () => {
		m.auth.mockResolvedValue({ user: { id: "o1", role: "OWNER", demoSessionId: "d1" } });
		m.signIn.mockRejectedValue(new TooManyAttempts());
		expect(await switchDemoRole()).toMatchObject({ ok: false, message: "Too many attempts, try again in a few minutes." });
	});

	it("returns a forbidden error when the provider refuses", async () => {
		m.auth.mockResolvedValue({ user: { id: "o1", role: "OWNER", demoSessionId: "d1" } });
		m.signIn.mockRejectedValue(new m.CredentialsSignin());
		expect(await switchDemoRole()).toMatchObject({ ok: false, code: "FORBIDDEN" });
	});
});

describe("signOutAction", () => {
	it("signs out and lands on /sign-in", async () => {
		await signOutAction();
		expect(m.signOut).toHaveBeenCalledWith({ redirectTo: "/sign-in" });
	});
});
