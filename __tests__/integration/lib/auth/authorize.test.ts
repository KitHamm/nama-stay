import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next-auth", () => ({ CredentialsSignin: class CredentialsSignin extends Error {} }));

import { prisma } from "@/lib/prisma";
import { createDemoPair, createLoginAttempt, resetDatabase } from "../../../utils/db";

const { authorize } = await import("@/lib/auth/authorize");
const { TooManyAttempts } = await import("@/lib/auth/errors");
const { hashIp } = await import("@/lib/auth/client-ip");

const request = (ip = "203.0.113.5") => new Request("http://localhost/api/auth/callback/credentials", { headers: { "x-real-ip": ip } });
const failures = () => prisma.loginAttempt.count({ where: { kind: "FAILED_SIGN_IN" } });

describe("authorize against the database", () => {
	beforeEach(async () => {
		await resetDatabase();
	});

	it("signs in the right login and returns its demo session", async () => {
		const { owner, demoSession } = await createDemoPair({ password: "right-pw" });
		const result = await authorize({ email: owner.email, password: "right-pw" }, request());
		expect(result).toEqual({
			id: owner.id,
			email: owner.email,
			name: owner.name,
			role: "OWNER",
			demoSessionId: demoSession.id,
			demoExpiresAt: demoSession.expiresAt.getTime(),
		});
		expect(await failures()).toBe(0);
	});

	it("gives null and records a failure for a wrong password or an unknown email", async () => {
		const { owner } = await createDemoPair({ password: "right-pw" });
		expect(await authorize({ email: owner.email, password: "wrong" }, request())).toBeNull();
		expect(await authorize({ email: "nobody@nama-stay.demo", password: "wrong" }, request())).toBeNull();
		expect(await failures()).toBe(2);
	});

	it("gives null for a login whose demo session has expired, even with the right password", async () => {
		const { owner } = await createDemoPair({ password: "right-pw", expiresAt: new Date(Date.now() - 1000) });
		expect(await authorize({ email: owner.email, password: "right-pw" }, request())).toBeNull();
		expect(await failures()).toBe(1);
	});

	it("throws too_many_attempts on the 6th attempt for one email, even with the right password", async () => {
		const { owner } = await createDemoPair({ password: "right-pw" });
		for (let i = 0; i < 5; i++)
			expect(await authorize({ email: owner.email, password: "wrong" }, request(`198.51.100.${i}`))).toBeNull();
		await expect(authorize({ email: owner.email, password: "right-pw" }, request("198.51.100.99"))).rejects.toBeInstanceOf(
			TooManyAttempts,
		);
		expect(await failures()).toBe(5);
	});

	it("throws too_many_attempts after 5 failures from one IP across different emails", async () => {
		const { owner } = await createDemoPair({ password: "right-pw" });
		for (let i = 0; i < 5; i++) await authorize({ email: `x${i}@nama-stay.demo`, password: "wrong" }, request("198.51.100.1"));
		await expect(authorize({ email: owner.email, password: "right-pw" }, request("198.51.100.1"))).rejects.toBeInstanceOf(
			TooManyAttempts,
		);
		// another IP is unaffected
		expect(await authorize({ email: owner.email, password: "right-pw" }, request("198.51.100.2"))).not.toBeNull();
	});

	it("does not count attempts older than 15 minutes", async () => {
		const { owner } = await createDemoPair({ password: "right-pw" });
		for (let i = 0; i < 5; i++) {
			await createLoginAttempt({
				email: owner.email,
				ipHash: hashIp("203.0.113.5"),
				createdAt: new Date(Date.now() - 16 * 60 * 1000),
			});
		}
		expect(await authorize({ email: owner.email, password: "right-pw" }, request())).not.toBeNull();
	});
});
