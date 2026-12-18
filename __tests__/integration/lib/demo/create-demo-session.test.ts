import bcrypt from "bcryptjs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { createDemoSession as makeDemoSession, resetDatabase } from "../../../utils/db";
import { createDemoSession, MAX_LIVE_DEMO_SESSIONS } from "@/lib/demo/create-demo-session";

const HOUR = 60 * 60 * 1000;

describe("createDemoSession", () => {
	beforeEach(async () => {
		await resetDatabase();
	});

	it("creates one demo session expiring 24 hours later with an owner and an admin", async () => {
		const now = new Date("2026-12-18T12:00:00Z");
		const result = await createDemoSession("ip-1", now);
		if (result.status !== "created") throw new Error(`expected created, got ${result.status}`);
		const session = await prisma.demoSession.findUniqueOrThrow({ where: { id: result.demoSessionId }, include: { users: true } });
		expect(session.expiresAt.getTime() - now.getTime()).toBe(24 * HOUR);
		expect(session.ipHash).toBe("ip-1");
		expect(session.users).toHaveLength(2);
		const owner = session.users.find((u) => u.role === "OWNER");
		const admin = session.users.find((u) => u.role === "ADMIN");
		expect(owner?.email).toBe(result.credentials.ownerEmail);
		expect(admin?.email).toBe(result.credentials.adminEmail);
		expect(owner?.email).toMatch(/^owner\..+@nama-stay\.demo$/);
		expect(admin?.email).toMatch(/^admin\..+@nama-stay\.demo$/);
		expect(owner?.email).not.toBe(admin?.email);
	});

	it("stores the same bcrypt hash of the returned password on both logins, and the plain password nowhere", async () => {
		const result = await createDemoSession("ip-1");
		if (result.status !== "created") throw new Error("expected created");
		const users = await prisma.user.findMany();
		expect(users[0].passwordHash).toBe(users[1].passwordHash);
		expect(users[0].passwordHash).toMatch(/^\$2[aby]\$/);
		expect(await bcrypt.compare(result.credentials.password, users[0].passwordHash)).toBe(true);
		expect(result.credentials.password.length).toBeGreaterThanOrEqual(16);
		const dump = JSON.stringify({
			users: await prisma.user.findMany(),
			sessions: await prisma.demoSession.findMany(),
			attempts: await prisma.loginAttempt.findMany(),
		});
		expect(dump).not.toContain(result.credentials.password);
	});

	it("gives each demo session different emails and passwords", async () => {
		const a = await createDemoSession("ip-1");
		const b = await createDemoSession("ip-2");
		if (a.status !== "created" || b.status !== "created") throw new Error("expected created");
		expect(a.credentials.ownerEmail).not.toBe(b.credentials.ownerEmail);
		expect(a.credentials.password).not.toBe(b.credentials.password);
	});

	it("refuses the 6th creation from one IP within an hour, with the minutes until the oldest frees up", async () => {
		const now = new Date("2026-12-18T12:00:00Z");
		for (let i = 0; i < 5; i++) {
			const at = new Date(now.getTime() - (50 - i) * 60 * 1000);
			expect((await createDemoSession("ip-1", at)).status).toBe("created");
		}
		// the oldest was 50 minutes before `now`, so it leaves the hour in 10 minutes
		expect(await createDemoSession("ip-1", now)).toEqual({ status: "rate-limited", retryInMinutes: 10 });
		expect(await prisma.demoSession.count()).toBe(5);
		expect(await prisma.user.count()).toBe(10);
	});

	it("rounds the wait up and never says less than 1 minute", async () => {
		const now = new Date("2026-12-18T12:00:00Z");
		for (let i = 0; i < 5; i++) await makeDemoSession({ ipHash: "ip-1", createdAt: new Date(now.getTime() - HOUR + 30_000 + i) });
		expect(await createDemoSession("ip-1", now)).toEqual({ status: "rate-limited", retryInMinutes: 1 });
	});

	it("does not limit a different IP", async () => {
		const now = new Date();
		for (let i = 0; i < 5; i++) await makeDemoSession({ ipHash: "ip-1", createdAt: new Date(now.getTime() - 60_000) });
		expect((await createDemoSession("ip-2", now)).status).toBe("created");
	});

	it("does not count a creation older than an hour", async () => {
		const now = new Date();
		for (let i = 0; i < 5; i++) await makeDemoSession({ ipHash: "ip-1", createdAt: new Date(now.getTime() - HOUR - 1000) });
		expect((await createDemoSession("ip-1", now)).status).toBe("created");
	});

	it("refuses when 200 demo sessions are live, and creates nothing", async () => {
		const now = new Date();
		await prisma.demoSession.createMany({
			data: Array.from({ length: MAX_LIVE_DEMO_SESSIONS }, (_, i) => ({
				ipHash: `ip-${i}`,
				createdAt: new Date(now.getTime() - 2 * HOUR),
				expiresAt: new Date(now.getTime() + HOUR),
			})),
		});
		expect(await createDemoSession("ip-new", now)).toEqual({ status: "full" });
		expect(await prisma.demoSession.count()).toBe(MAX_LIVE_DEMO_SESSIONS);
		expect(await prisma.user.count()).toBe(0);
	});

	it("does no bcrypt work when refused for the hourly limit or the live cap, and does when created", async () => {
		const hashSpy = vi.spyOn(bcrypt, "hash");
		try {
			const now = new Date("2026-12-18T12:00:00Z");
			for (let i = 0; i < 5; i++) await makeDemoSession({ ipHash: "ip-1", createdAt: new Date(now.getTime() - 60_000) });
			expect((await createDemoSession("ip-1", now)).status).toBe("rate-limited");
			expect(hashSpy).not.toHaveBeenCalled();

			await prisma.demoSession.createMany({
				data: Array.from({ length: MAX_LIVE_DEMO_SESSIONS }, (_, i) => ({
					ipHash: `cap-${i}`,
					createdAt: new Date(now.getTime() - 2 * HOUR),
					expiresAt: new Date(now.getTime() + HOUR),
				})),
			});
			expect((await createDemoSession("ip-new", now)).status).toBe("full");
			expect(hashSpy).not.toHaveBeenCalled();

			await resetDatabase();
			expect((await createDemoSession("ip-ok", now)).status).toBe("created");
			expect(hashSpy).toHaveBeenCalledTimes(1);
		} finally {
			hashSpy.mockRestore();
		}
	});

	it("does not count expired demo sessions towards the cap", async () => {
		const now = new Date();
		await prisma.demoSession.createMany({
			data: Array.from({ length: MAX_LIVE_DEMO_SESSIONS }, (_, i) => ({
				ipHash: `ip-${i}`,
				createdAt: new Date(now.getTime() - 30 * HOUR),
				expiresAt: new Date(now.getTime() - HOUR),
			})),
		});
		expect((await createDemoSession("ip-new", now)).status).toBe("created");
	});

	it("allows the 200th live demo session", async () => {
		const now = new Date();
		await prisma.demoSession.createMany({
			data: Array.from({ length: MAX_LIVE_DEMO_SESSIONS - 1 }, (_, i) => ({
				ipHash: `ip-${i}`,
				createdAt: new Date(now.getTime() - 2 * HOUR),
				expiresAt: new Date(now.getTime() + HOUR),
			})),
		});
		expect((await createDemoSession("ip-new", now)).status).toBe("created");
	});

	it("can't exceed the hourly limit under concurrent creations", async () => {
		const results = await Promise.all(Array.from({ length: 8 }, () => createDemoSession("ip-race")));
		expect(results.filter((r) => r.status === "created")).toHaveLength(5);
		expect(results.filter((r) => r.status === "rate-limited")).toHaveLength(3);
		expect(await prisma.demoSession.count({ where: { ipHash: "ip-race" } })).toBe(5);
	});

	it("can't exceed the live cap under concurrent creations", async () => {
		const now = new Date();
		await prisma.demoSession.createMany({
			data: Array.from({ length: MAX_LIVE_DEMO_SESSIONS - 2 }, (_, i) => ({
				ipHash: `ip-${i}`,
				createdAt: new Date(now.getTime() - 2 * HOUR),
				expiresAt: new Date(now.getTime() + HOUR),
			})),
		});
		const results = await Promise.all(Array.from({ length: 5 }, (_, i) => createDemoSession(`ip-race-${i}`, now)));
		expect(results.filter((r) => r.status === "created")).toHaveLength(2);
		expect(results.filter((r) => r.status === "full")).toHaveLength(3);
		expect(await prisma.demoSession.count()).toBe(MAX_LIVE_DEMO_SESSIONS);
	});
});

describe("demo session data rules", () => {
	beforeEach(async () => {
		await resetDatabase();
	});

	it("deleting a demo session deletes its logins", async () => {
		const result = await createDemoSession("ip-1");
		if (result.status !== "created") throw new Error("expected created");
		await prisma.demoSession.delete({ where: { id: result.demoSessionId } });
		expect(await prisma.user.count()).toBe(0);
	});

	it("allows only one owner and one admin per demo session", async () => {
		const result = await createDemoSession("ip-1");
		if (result.status !== "created") throw new Error("expected created");
		await expect(
			prisma.user.create({
				data: { email: "third@nama-stay.demo", name: "T", role: "OWNER", passwordHash: "x", demoSessionId: result.demoSessionId },
			}),
		).rejects.toThrow();
	});

	it("does not allow a user without a demo session", async () => {
		await expect(
			prisma.user.create({
				data: { email: "lone@nama-stay.demo", name: "L", role: "ADMIN", passwordHash: "x" } as never,
			}),
		).rejects.toThrow();
	});
});
