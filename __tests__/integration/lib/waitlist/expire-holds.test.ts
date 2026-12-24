import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { auth, logCalls, lock } = vi.hoisted(() => ({
	auth: vi.fn(),
	logCalls: [] as unknown[][],
	// Runs once the real session lock is held, to move the clock as a long wait would.
	lock: { afterAcquired: undefined as (() => void) | undefined },
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/bookings/session-locks", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@/lib/bookings/session-locks")>();
	return {
		...actual,
		lockSessions: async (...args: Parameters<typeof actual.lockSessions>) => {
			await actual.lockSessions(...args);
			lock.afterAcquired?.();
		},
	};
});
vi.mock("@/auth", () => ({ auth }));
vi.mock("next-auth", () => ({ CredentialsSignin: class CredentialsSignin extends Error {} }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => ({ set: vi.fn() }) }));
vi.mock("next/navigation", () => ({
	redirect: (to: string) => {
		throw new Error(`REDIRECT:${to}`);
	},
}));
vi.mock("@kithamm/logger", () => {
	const record = (...args: unknown[]) => void logCalls.push(args);
	return { createLogger: () => ({ info: record, warn: record, error: record, debug: record }) };
});

const { prisma } = await import("@/lib/prisma");
const { expireHolds, EXPIRE_BATCH_SIZE } = await import("@/lib/waitlist/expire-holds");
const { claimSpots } = await import("@/app/actions/waitlist");
const { purgeExpiredDemos } = await import("@/lib/demo/purge-expired-demos");
const { mailer } = await import("@/lib/email/mailer");
const { resetDatabase } = await import("../../../utils/db");
const { NOW, formData, sessionFor } = await import("../../../utils/studio");
const { addEntry, at, entriesOf, inbox, makeSession, makeWaitlistStudio, subjects, takenCount } = await import("../../../utils/waitlist");
type Studio = Awaited<ReturnType<typeof makeWaitlistStudio>>;

describe("ending lapsed holds", () => {
	let studio: Studio;

	beforeEach(async () => {
		vi.restoreAllMocks();
		vi.clearAllMocks();
		logCalls.length = 0;
		lock.afterAcquired = undefined;
		await resetDatabase();
		vi.useFakeTimers({ toFake: ["Date"] });
		vi.setSystemTime(NOW);
		studio = await makeWaitlistStudio("ip-1");
	});
	afterEach(() => vi.useRealTimers());

	async function lapsedSession(startsInHours = 48, until = at(-1)) {
		const session = await makeSession(studio, { capacity: 1, startsInHours });
		await addEntry(studio, session.id, studio.biscuit, { until, joinedAt: at(-5) });
		await addEntry(studio, session.id, studio.juniper, { joinedAt: at(-4) });
		return session;
	}

	it("ends the hold, sends the lapsed email and offers the spot to the next dog", async () => {
		const session = await lapsedSession();

		expect(await expireHolds()).toEqual({ settled: 1, failed: 0, remaining: false });

		expect(await entriesOf(session.id)).toEqual([{ dogId: studio.juniper, until: at(2) }]);
		const sent = await inbox(studio);
		const lapsed = sent.find((email) => email.subject.startsWith("Hold ended: "));
		expect(lapsed?.paragraphs.join("\n")).toContain("The spot held for Biscuit was not claimed by 12:00, so it has been released.");
		expect(sent.filter((email) => email.subject.startsWith("A spot is held for Juniper: "))).toHaveLength(1);
		expect(sent).toHaveLength(2);
	});

	it("puts the spot back on sale when nobody is waiting", async () => {
		const session = await makeSession(studio, { capacity: 1 });
		await addEntry(studio, session.id, studio.biscuit, { until: NOW });
		await expireHolds();
		expect(await takenCount(session.id)).toBe(0);
		expect(await subjects(studio)).toEqual([expect.stringMatching(/^Hold ended: /)]);
	});

	it("leaves a live hold alone", async () => {
		const session = await lapsedSession(48, new Date(NOW.getTime() + 1));
		expect(await expireHolds()).toEqual({ settled: 0, failed: 0, remaining: false });
		expect((await entriesOf(session.id))[0]).toEqual({ dogId: studio.biscuit, until: new Date(NOW.getTime() + 1) });
		expect(await inbox(studio)).toEqual([]);
	});

	it("does nothing on a second run", async () => {
		const session = await lapsedSession();
		await expireHolds();
		const after = await entriesOf(session.id);
		expect(await expireHolds()).toEqual({ settled: 0, failed: 0, remaining: false });
		expect(await entriesOf(session.id)).toEqual(after);
		expect(await inbox(studio)).toHaveLength(2);
	});

	it("skips a session that has started", async () => {
		const session = await lapsedSession(0);
		expect(await expireHolds()).toMatchObject({ settled: 0 });
		expect(await entriesOf(session.id)).toHaveLength(2);
		expect(await inbox(studio)).toEqual([]);
	});

	it("offers a full two hours from the real time when the run started earlier", async () => {
		const session = await lapsedSession();

		await expireHolds(at(-0.5));

		expect(await entriesOf(session.id)).toEqual([{ dogId: studio.juniper, until: at(2) }]);
	});

	it("counts the two hours from when the session lock is held, not from before the wait", async () => {
		const session = await lapsedSession();
		lock.afterAcquired = () => vi.setSystemTime(at(0.5));

		await expireHolds();

		expect(await entriesOf(session.id)).toEqual([{ dogId: studio.juniper, until: at(2.5) }]);
	});

	it("leaves alone a session that has started since the run's time", async () => {
		const session = await lapsedSession(-1, at(-3));

		expect(await expireHolds(at(-2))).toEqual({ settled: 1, failed: 0, remaining: false });

		expect(await entriesOf(session.id)).toEqual([
			{ dogId: studio.biscuit, until: at(-3) },
			{ dogId: studio.juniper, until: null },
		]);
		expect(await inbox(studio)).toEqual([]);
	});

	it("skips an expired demo", async () => {
		const session = await lapsedSession();
		await prisma.demoSession.update({ where: { id: studio.demoSessionId }, data: { expiresAt: at(-1) } });
		expect(await expireHolds()).toMatchObject({ settled: 0 });
		expect(await entriesOf(session.id)).toHaveLength(2);
	});

	it("handles a bounded batch and says more remain", async () => {
		const template = await makeSession(studio, { capacity: 1 });
		const extra = EXPIRE_BATCH_SIZE + 1;
		for (let i = 0; i < extra; i++) {
			const { id } = await prisma.classSession.create({
				data: {
					demoSessionId: studio.demoSessionId,
					weeklySlotId: template.weeklySlotId,
					classTypeId: template.classTypeId,
					instructorId: template.instructorId,
					capacity: 1,
					startsAt: new Date(at(100).getTime() + i * 60_000),
					endsAt: new Date(at(101).getTime() + i * 60_000),
				},
			});
			await addEntry(studio, id, studio.biscuit, { until: at(-1) });
		}
		const send = vi.spyOn(mailer, "send").mockResolvedValue(undefined as never);

		expect(await expireHolds()).toEqual({ settled: EXPIRE_BATCH_SIZE, failed: 0, remaining: true });
		expect(await prisma.waitlistEntry.count()).toBe(1);
		expect(await expireHolds()).toEqual({ settled: 1, failed: 0, remaining: false });
		expect(send).toHaveBeenCalledTimes(extra);
	}, 30_000);

	it("carries on after one session fails, reporting that more remain", async () => {
		const first = await lapsedSession(24);
		const second = await lapsedSession(48);
		vi.spyOn(prisma, "$transaction").mockRejectedValueOnce(new Error("db down"));

		expect(await expireHolds()).toEqual({ settled: 1, failed: 1, remaining: true });

		expect(await entriesOf(first.id)).toHaveLength(2);
		expect(await entriesOf(second.id)).toEqual([{ dogId: studio.juniper, until: at(2) }]);
	});

	it("keeps the lapse when the emails fail, and logs no names", async () => {
		const session = await lapsedSession();
		vi.spyOn(mailer, "send").mockRejectedValue(new Error("mail down"));

		expect(await expireHolds()).toMatchObject({ settled: 1, failed: 0 });

		expect(await entriesOf(session.id)).toEqual([{ dogId: studio.juniper, until: at(2) }]);
		expect(JSON.stringify(logCalls)).not.toMatch(/Biscuit|Juniper/);
	});

	it("never overfills when a claim races the job at the deadline", async () => {
		const session = await lapsedSession(48, NOW);
		auth.mockResolvedValue(sessionFor(studio, "OWNER"));

		await Promise.allSettled([claimSpots(session.id, undefined, formData({ dog: studio.biscuit })), expireHolds()]);

		expect(await prisma.booking.count({ where: { classSessionId: session.id } })).toBe(0);
		expect(await takenCount(session.id)).toBe(1);
		expect(await entriesOf(session.id)).toEqual([{ dogId: studio.juniper, until: at(2) }]);
		// One lapsed email and one offer, whichever got there first.
		expect(await inbox(studio)).toHaveLength(2);
	});

	it("does not stop an expired demo with a waitlist from being purged", async () => {
		await lapsedSession();
		await prisma.demoSession.update({ where: { id: studio.demoSessionId }, data: { expiresAt: at(-3) } });

		expect(await purgeExpiredDemos()).toMatchObject({ deleted: 1, failed: 0 });

		expect(await prisma.waitlistEntry.count()).toBe(0);
	});
});
