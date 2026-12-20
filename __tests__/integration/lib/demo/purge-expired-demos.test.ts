import { beforeEach, describe, expect, it, vi } from "vitest";

const { logCalls } = vi.hoisted(() => ({ logCalls: [] as { level: string; args: unknown[] }[] }));
vi.mock("@kithamm/logger", () => {
	const at =
		(level: string) =>
		(...args: unknown[]) =>
			void logCalls.push({ level, args });
	return { createLogger: () => ({ info: at("info"), warn: at("warn"), error: at("error"), debug: at("debug") }) };
});

const { prisma } = await import("@/lib/prisma");
const { purgeExpiredDemos, PURGE_BATCH_SIZE, PURGE_MAX_ROUNDS } = await import("@/lib/demo/purge-expired-demos");
const { createDemoSession, DEMO_LIFETIME_MS } = await import("@/lib/demo/create-demo-session");
const { createDemoSession: bareDemo, createLoginAttempt, resetDatabase } = await import("../../../utils/db");

const MIN = 60_000;
const HOUR = 60 * MIN;
const NOW = new Date("2026-12-20T12:00:00Z");

// A fully populated demo (template clone, past week, starter dogs, regulars' bookings) that expires `expiredAgoMs`
// before NOW, plus an owner booking, inbox messages and contact attempts.
async function populated(ipHash: string, expiredAgoMs: number) {
	const created = new Date(NOW.getTime() - expiredAgoMs - DEMO_LIFETIME_MS);
	const result = await createDemoSession(ipHash, created);
	if (result.status !== "created") throw new Error(`expected created, got ${result.status}`);
	const demoSessionId = result.demoSessionId;
	const owner = await prisma.user.findFirstOrThrow({ where: { demoSessionId, role: "OWNER" } });
	const dog = await prisma.dog.findFirstOrThrow({ where: { demoSessionId, ownerUserId: owner.id } });
	const session = await prisma.classSession.findFirstOrThrow({ where: { demoSessionId }, orderBy: { startsAt: "desc" } });
	const booking = await prisma.booking.create({ data: { demoSessionId, classSessionId: session.id, ownerUserId: owner.id } });
	await prisma.bookingDog.create({ data: { demoSessionId, bookingId: booking.id, classSessionId: session.id, dogId: dog.id } });
	await prisma.demoEmail.createMany({
		data: [1, 2].map((n) => ({
			demoSessionId,
			fromName: "Studio",
			fromAddress: "hello@nama-stay.demo",
			toName: "Owner",
			toAddress: owner.email,
			subject: `Message ${n}`,
			paragraphs: ["Hi"],
			signOff: "Bye",
		})),
	});
	for (let i = 0; i < 2; i++) {
		await prisma.loginAttempt.create({ data: { kind: "CONTACT_SEND", ipHash, demoSessionId } });
	}
	return demoSessionId;
}

async function counts(demoSessionId: string) {
	const where = { demoSessionId };
	const userIds = (await prisma.user.findMany({ where, select: { id: true } })).map((u) => u.id);
	return {
		demoSession: await prisma.demoSession.count({ where: { id: demoSessionId } }),
		user: userIds.length,
		classType: await prisma.classType.count({ where }),
		instructor: await prisma.instructor.count({ where }),
		weeklySlot: await prisma.weeklySlot.count({ where }),
		classSession: await prisma.classSession.count({ where }),
		dog: await prisma.dog.count({ where }),
		booking: await prisma.booking.count({ where }),
		bookingDog: await prisma.bookingDog.count({ where }),
		demoEmail: await prisma.demoEmail.count({ where }),
		loginAttempt: await prisma.loginAttempt.count({ where }),
		userBookings: await prisma.booking.count({ where: { ownerUserId: { in: userIds } } }),
	};
}

describe("purgeExpiredDemos", () => {
	beforeEach(async () => {
		await resetDatabase();
		logCalls.length = 0;
	});

	it("deletes only the demo expired over an hour ago, with every row it owned, and leaves the others intact", async () => {
		const live = await populated("ip-live", -2 * HOUR);
		const recent = await populated("ip-recent", 30 * MIN);
		const old = await populated("ip-old", 2 * HOUR);
		const before = { live: await counts(live), recent: await counts(recent), old: await counts(old) };
		expect(before.old.classSession).toBeGreaterThan(0);
		expect(before.old.bookingDog).toBeGreaterThan(0);
		expect(before.old.dog).toBeGreaterThan(0);
		expect(before.old.demoEmail).toBe(2);
		expect(before.old.loginAttempt).toBe(2);

		const result = await purgeExpiredDemos(NOW);

		expect(result).toEqual({ deleted: 1, failed: 0, remaining: false });
		expect(await counts(old)).toEqual(Object.fromEntries(Object.keys(before.old).map((k) => [k, 0])));
		expect(await counts(live)).toEqual(before.live);
		expect(await counts(recent)).toEqual(before.recent);
	});

	it("does not purge a demo expired exactly one hour ago, but purges one a millisecond older", async () => {
		const exact = await bareDemo({ expiresAt: new Date(NOW.getTime() - HOUR) });
		const older = await bareDemo({ expiresAt: new Date(NOW.getTime() - HOUR - 1) });
		expect(await purgeExpiredDemos(NOW)).toMatchObject({ deleted: 1 });
		expect(await prisma.demoSession.findUnique({ where: { id: exact.id } })).not.toBeNull();
		expect(await prisma.demoSession.findUnique({ where: { id: older.id } })).toBeNull();
	});

	it("leaves sign-in and switch attempts without a demo session untouched", async () => {
		await bareDemo({ expiresAt: new Date(NOW.getTime() - 3 * HOUR) });
		await createLoginAttempt({ kind: "FAILED_SIGN_IN", createdAt: new Date(NOW.getTime() - 3 * HOUR) });
		await createLoginAttempt({ kind: "FAILED_SIGN_IN" });
		await purgeExpiredDemos(NOW);
		expect(await prisma.loginAttempt.count({ where: { demoSessionId: null } })).toBe(2);
	});

	it("deletes nothing and reports remaining false when none is eligible", async () => {
		await bareDemo({ expiresAt: new Date(NOW.getTime() + HOUR) });
		expect(await purgeExpiredDemos(NOW)).toEqual({ deleted: 0, failed: 0, remaining: false });
		expect(await prisma.demoSession.count()).toBe(1);
	});

	async function seedEligible(count: number) {
		const ids: string[] = [];
		// Inserted newest first so insertion order differs from expiry order.
		for (let i = count; i >= 1; i--) {
			ids[i - 1] = (await bareDemo({ expiresAt: new Date(NOW.getTime() - HOUR - i * MIN) })).id;
		}
		return ids; // ids[0] is the newest expiry; the oldest is last
	}

	it("deletes the 50 oldest of 55 and reports remaining, then finishes with the next run", async () => {
		const ids = await seedEligible(55);
		expect(await purgeExpiredDemos(NOW)).toEqual({ deleted: 50, failed: 0, remaining: true });
		const left = (await prisma.demoSession.findMany({ select: { id: true } })).map((d) => d.id).sort();
		expect(left).toEqual(ids.slice(0, 5).sort());
		expect(await purgeExpiredDemos(NOW)).toEqual({ deleted: 5, failed: 0, remaining: false });
		expect(await prisma.demoSession.count()).toBe(0);
	});

	it("reports remaining false for exactly 50 eligible and true for 51", async () => {
		await seedEligible(PURGE_BATCH_SIZE);
		expect(await purgeExpiredDemos(NOW)).toEqual({ deleted: 50, failed: 0, remaining: false });
		await seedEligible(PURGE_BATCH_SIZE + 1);
		expect(await purgeExpiredDemos(NOW)).toEqual({ deleted: 50, failed: 0, remaining: true });
	});

	it("deletes each demo once when two runs overlap, with no error logged", async () => {
		await seedEligible(10);
		const [a, b] = await Promise.all([purgeExpiredDemos(NOW), purgeExpiredDemos(NOW)]);
		expect(a.deleted + b.deleted).toBe(10);
		expect(await prisma.demoSession.count()).toBe(0);
		expect(logCalls.filter((c) => c.level === "error")).toEqual([]);
	});

	it("logs the failed demo's id, carries on, counts only the others and reports remaining", async () => {
		const ids = await seedEligible(3);
		const failing = ids[1];
		const original = prisma.demoSession.deleteMany.bind(prisma.demoSession);
		const spy = vi.spyOn(prisma.demoSession, "deleteMany").mockImplementation(((args: { where?: { id?: string } }) => {
			if (args?.where?.id === failing) throw new Error("lock timeout");
			return original(args as never);
		}) as never);
		try {
			expect(await purgeExpiredDemos(NOW)).toEqual({ deleted: 2, failed: 1, remaining: true });
		} finally {
			spy.mockRestore();
		}
		const left = await prisma.demoSession.findMany({ select: { id: true } });
		expect(left.map((d) => d.id)).toEqual([failing]);
		const errors = logCalls.filter((c) => c.level === "error");
		expect(errors).toHaveLength(1);
		expect(JSON.stringify(errors[0].args)).toContain(failing);
	});

	function failFor(failing: Set<string>) {
		const original = prisma.demoSession.deleteMany.bind(prisma.demoSession);
		return vi.spyOn(prisma.demoSession, "deleteMany").mockImplementation(((args: { where?: { id?: string } }) => {
			if (args?.where?.id && failing.has(args.where.id)) throw new Error("lock timeout");
			return original(args as never);
		}) as never);
	}

	it("still deletes newer expired demos behind 50 persistently failing oldest ones", async () => {
		const ids = await seedEligible(60);
		const failing = new Set(ids.slice(10)); // the 50 oldest
		const spy = failFor(failing);
		try {
			expect(await purgeExpiredDemos(NOW)).toEqual({ deleted: 10, failed: 50, remaining: true });
		} finally {
			spy.mockRestore();
		}
		const left = (await prisma.demoSession.findMany({ select: { id: true } })).map((d) => d.id).sort();
		expect(left).toEqual([...failing].sort());
		// Each failing demo is tried once in the run.
		expect(logCalls.filter((c) => c.level === "error")).toHaveLength(50);
	});

	it("stops after PURGE_MAX_ROUNDS reads when every round finds only failing demos", async () => {
		const ids = await seedEligible(PURGE_BATCH_SIZE * PURGE_MAX_ROUNDS + 10);
		const failing = new Set(ids.slice(10)); // the 250 oldest
		const deleteSpy = failFor(failing);
		const findSpy = vi.spyOn(prisma.demoSession, "findMany");
		try {
			expect(await purgeExpiredDemos(NOW)).toEqual({ deleted: 0, failed: 250, remaining: true });
			expect(findSpy).toHaveBeenCalledTimes(PURGE_MAX_ROUNDS);
		} finally {
			deleteSpy.mockRestore();
			findSpy.mockRestore();
		}
		expect(await prisma.demoSession.count()).toBe(260);
	});

	it("throws when the first read fails", async () => {
		const spy = vi.spyOn(prisma.demoSession, "findMany").mockRejectedValue(new Error("db down"));
		try {
			await expect(purgeExpiredDemos(NOW)).rejects.toThrow("db down");
		} finally {
			spy.mockRestore();
		}
	});

	it("logs one info line with deleted, failed and remaining and no visitor data", async () => {
		const id = await populated("ip-secret-hash", 2 * HOUR);
		const owner = await prisma.user.findFirstOrThrow({ where: { demoSessionId: id, role: "OWNER" } });
		const dog = await prisma.dog.findFirstOrThrow({ where: { demoSessionId: id } });
		await purgeExpiredDemos(NOW);
		const info = logCalls.filter((c) => c.level === "info");
		expect(info).toHaveLength(1);
		const text = JSON.stringify(info[0].args);
		expect(text).toContain("deleted");
		expect(text).toContain("failed");
		expect(text).toContain("remaining");
		for (const secret of ["ip-secret-hash", owner.email, owner.name, dog.name]) expect(text).not.toContain(secret);
	});
});
