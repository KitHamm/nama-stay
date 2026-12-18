import { encode } from "next-auth/jwt";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next-auth", () => ({ CredentialsSignin: class CredentialsSignin extends Error {} }));

import { prisma } from "@/lib/prisma";
import { createDemoPair, createLoginAttempt, createUser, resetDatabase } from "../../../utils/db";

const { authorizeSwitch } = await import("@/lib/auth/authorize-switch");
const { TooManyAttempts } = await import("@/lib/auth/errors");

const COOKIE = "authjs.session-token";

async function requestAs(userId: string | null, options: { ip?: string; secret?: string; extra?: Record<string, unknown> } = {}) {
	const headers = new Headers({ "x-real-ip": options.ip ?? "203.0.113.5" });
	if (userId) {
		const token = await encode({
			token: { userId, role: "OWNER", demoSessionId: "x", demoExpiresAt: Date.now() + 1000, ...options.extra },
			secret: options.secret ?? process.env.AUTH_SECRET!,
			salt: COOKIE,
		});
		headers.set("cookie", `${COOKIE}=${token}`);
	}
	return new Request("http://localhost/api/auth/callback/demo-switch", { method: "POST", headers });
}

describe("authorizeSwitch", () => {
	beforeEach(async () => {
		await resetDatabase();
	});

	it("returns the admin login of the owner's own demo session, with the demo session's expiry", async () => {
		const { owner, admin, demoSession } = await createDemoPair();
		const result = await authorizeSwitch({}, await requestAs(owner.id));
		expect(result).toEqual({
			id: admin.id,
			email: admin.email,
			name: admin.name,
			role: "ADMIN",
			demoSessionId: demoSession.id,
			demoExpiresAt: demoSession.expiresAt.getTime(),
		});
	});

	it("returns the owner login for an admin caller", async () => {
		const { owner, admin } = await createDemoPair();
		const result = await authorizeSwitch({}, await requestAs(admin.id));
		expect(result).toMatchObject({ id: owner.id, role: "OWNER" });
	});

	it("never reaches another demo session's login, whatever the body or token claims", async () => {
		const mine = await createDemoPair();
		const theirs = await createDemoPair();
		const body = { userId: theirs.admin.id, email: theirs.admin.email, demoSessionId: theirs.demoSession.id, role: "ADMIN" };
		const result = await authorizeSwitch(body, await requestAs(mine.owner.id, { extra: { demoSessionId: theirs.demoSession.id } }));
		expect(result).toMatchObject({ id: mine.admin.id, demoSessionId: mine.demoSession.id });
		expect(result?.id).not.toBe(theirs.admin.id);
	});

	it("returns null without a request, without a cookie, with a forged cookie, or with a token of another secret", async () => {
		const { owner } = await createDemoPair();
		expect(await authorizeSwitch({})).toBeNull();
		expect(await authorizeSwitch({}, await requestAs(null))).toBeNull();
		expect(await authorizeSwitch({}, await requestAs(owner.id, { secret: "not-the-real-secret" }))).toBeNull();
	});

	it("returns null for a token whose user no longer exists", async () => {
		expect(await authorizeSwitch({}, await requestAs("missing-user-id"))).toBeNull();
	});

	it("returns null once the demo session has expired", async () => {
		const { owner } = await createDemoPair({ expiresAt: new Date(Date.now() - 1000) });
		expect(await authorizeSwitch({}, await requestAs(owner.id))).toBeNull();
	});

	it("returns null for a user whose demo session has no other login", async () => {
		const lone = await createUser({ role: "OWNER" });
		expect(await authorizeSwitch({}, await requestAs(lone.id))).toBeNull();
	});

	it("records a SWITCH attempt for each switch, with the hashed IP", async () => {
		const { owner, admin } = await createDemoPair();
		await authorizeSwitch({}, await requestAs(owner.id, { ip: "203.0.113.77" }));
		const rows = await prisma.loginAttempt.findMany();
		expect(rows).toHaveLength(1);
		expect(rows[0]).toMatchObject({ kind: "SWITCH", email: admin.email });
		expect(rows[0].ipHash).not.toContain("203.0.113.77");
	});

	it("throws too_many_attempts after 10 switches from one IP, and records nothing more", async () => {
		const { owner } = await createDemoPair();
		for (let i = 0; i < 10; i++) expect(await authorizeSwitch({}, await requestAs(owner.id, { ip: "203.0.113.9" }))).not.toBeNull();
		await expect(authorizeSwitch({}, await requestAs(owner.id, { ip: "203.0.113.9" }))).rejects.toBeInstanceOf(TooManyAttempts);
		expect(await prisma.loginAttempt.count({ where: { kind: "SWITCH" } })).toBe(10);
	});

	it("throws too_many_attempts after 10 switches for one demo session, from any IP", async () => {
		const { owner, admin } = await createDemoPair();
		for (let i = 0; i < 10; i++) await createLoginAttempt({ kind: "SWITCH", email: admin.email, ipHash: `other-${i}` });
		await expect(authorizeSwitch({}, await requestAs(owner.id, { ip: "198.51.100.200" }))).rejects.toBeInstanceOf(TooManyAttempts);
	});

	it("does not throttle another demo session or IP because of someone else's switches", async () => {
		const a = await createDemoPair();
		const b = await createDemoPair();
		for (let i = 0; i < 10; i++) await createLoginAttempt({ kind: "SWITCH", email: a.admin.email, ipHash: `other-${i}` });
		expect(await authorizeSwitch({}, await requestAs(b.owner.id, { ip: "198.51.100.201" }))).not.toBeNull();
	});
});
