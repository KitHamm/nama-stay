import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { auth, revalidatePath } = vi.hoisted(() => ({ auth: vi.fn(), revalidatePath: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/auth", () => ({ auth }));
vi.mock("next-auth", () => ({ CredentialsSignin: class CredentialsSignin extends Error {} }));
vi.mock("next/cache", () => ({ revalidatePath }));
vi.mock("next/navigation", () => ({
	redirect: (to: string) => {
		throw new Error(`REDIRECT:${to}`);
	},
}));
vi.mock("@kithamm/logger", () => ({ createLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }) }));

const { prisma } = await import("@/lib/prisma");
const { markAttendance } = await import("@/app/actions/attendance");
const { resetDatabase } = await import("../../../utils/db");
const { NOW, makeStudio, sessionFor, bookDogs } = await import("../../../utils/studio");
type Studio = Awaited<ReturnType<typeof makeStudio>>;
type Mark = "PRESENT" | "ABSENT" | null;

const row = (id: string) => prisma.bookingDog.findUniqueOrThrow({ where: { id } });

describe("markAttendance against the database", () => {
	let mine: Studio;
	let other: Studio;
	let pastDog: string; // a booked dog in a session that has started, unmarked
	let futureDog: string; // a booked dog in a session that hasn't

	beforeEach(async () => {
		vi.clearAllMocks();
		await resetDatabase();
		vi.useFakeTimers({ toFake: ["Date"] });
		vi.setSystemTime(NOW);
		mine = await makeStudio("ip-1");
		other = await makeStudio("ip-2");
		auth.mockResolvedValue(sessionFor(mine, "ADMIN"));
		const past = await prisma.classSession.findFirstOrThrow({ where: { demoSessionId: mine.demoSessionId, startsAt: { lte: NOW } } });
		const future = await prisma.classSession.findFirstOrThrow({
			where: { demoSessionId: mine.demoSessionId, startsAt: { gt: NOW } },
		});
		[pastDog] = await bookDogs(mine, past.id, 1, "Past");
		[futureDog] = await bookDogs(mine, future.id, 1, "Future");
	});
	afterEach(() => vi.useRealTimers());

	describe("access, before any database work", () => {
		const situations: [string, () => void, string][] = [
			["no session", () => auth.mockResolvedValue(null), "NOT_AUTHORIZED"],
			["an owner", () => auth.mockResolvedValue(sessionFor(mine, "OWNER")), "FORBIDDEN"],
			["an expired demo", () => auth.mockResolvedValue({ demoExpired: true }), "EXPIRED"],
		];
		for (const [who, setUp, code] of situations) {
			it(`refuses ${who} with ${code} and changes nothing`, async () => {
				setUp();
				const find = vi.spyOn(prisma.bookingDog, "findFirst");
				expect(await markAttendance(pastDog, "PRESENT")).toMatchObject({ ok: false, code });
				expect(find).not.toHaveBeenCalled();
				expect((await row(pastDog)).attendance).toBeNull();
				find.mockRestore();
			});
		}
	});

	it("marks present with the time it was marked", async () => {
		expect(await markAttendance(pastDog, "PRESENT")).toMatchObject({ ok: true });
		const after = await row(pastDog);
		expect(after.attendance).toBe("PRESENT");
		expect(after.attendanceMarkedAt).toEqual(NOW);
	});

	it("marks absent, then changes a mark", async () => {
		await markAttendance(pastDog, "PRESENT");
		expect(await markAttendance(pastDog, "ABSENT")).toMatchObject({ ok: true });
		expect((await row(pastDog)).attendance).toBe("ABSENT");
	});

	it("clears the mark and the time with null", async () => {
		await markAttendance(pastDog, "ABSENT");
		expect(await markAttendance(pastDog, null)).toMatchObject({ ok: true });
		const after = await row(pastDog);
		expect(after.attendance).toBeNull();
		expect(after.attendanceMarkedAt).toBeNull();
	});

	it("revalidates the session page", async () => {
		await markAttendance(pastDog, "PRESENT");
		const { classSessionId } = await row(pastDog);
		expect(revalidatePath).toHaveBeenCalledWith(`/admin/sessions/${classSessionId}`);
	});

	it("refuses before the session starts with CONFLICT, and changes nothing", async () => {
		const result = await markAttendance(futureDog, "PRESENT");
		expect(result).toMatchObject({ ok: false, code: "CONFLICT", message: "Attendance opens when the session starts." });
		expect((await row(futureDog)).attendance).toBeNull();
		expect(revalidatePath).not.toHaveBeenCalled();
	});

	it("opens at the start: a session starting exactly now is markable, one millisecond later is not", async () => {
		const { classSessionId } = await row(futureDog);
		await prisma.classSession.update({ where: { id: classSessionId }, data: { startsAt: new Date(NOW.getTime() + 1) } });
		expect(await markAttendance(futureDog, "PRESENT")).toMatchObject({ ok: false, code: "CONFLICT" });
		await prisma.classSession.update({
			where: { id: classSessionId },
			data: { startsAt: NOW, endsAt: new Date(NOW.getTime() + 3_600_000) },
		});
		expect(await markAttendance(futureDog, "PRESENT")).toMatchObject({ ok: true });
	});

	it("allows marking long after the session, while the demo lives", async () => {
		vi.setSystemTime(new Date(NOW.getTime() + 20 * 3_600_000));
		expect(await markAttendance(pastDog, "ABSENT")).toMatchObject({ ok: true });
	});

	it("returns NOT_FOUND for a made-up id and a malformed one", async () => {
		expect(await markAttendance("made-up-id", "PRESENT")).toMatchObject({ ok: false, code: "NOT_FOUND" });
		expect(await markAttendance("", "PRESENT")).toMatchObject({ ok: false, code: "NOT_FOUND" });
		expect(await markAttendance("x".repeat(100), "PRESENT")).toMatchObject({ ok: false, code: "NOT_FOUND" });
	});

	it("returns NOT_FOUND for another demo's booked dog and changes nothing in it", async () => {
		const theirSession = await prisma.classSession.findFirstOrThrow({
			where: { demoSessionId: other.demoSessionId, startsAt: { lte: NOW } },
		});
		const theirs = await prisma.bookingDog.findFirstOrThrow({ where: { classSessionId: theirSession.id } });
		const before = await row(theirs.id);
		expect(await markAttendance(theirs.id, "ABSENT")).toMatchObject({ ok: false, code: "NOT_FOUND" });
		expect(await row(theirs.id)).toEqual(before);
	});

	it("returns NOT_FOUND for a dog whose booking has gone", async () => {
		const { bookingId } = await row(pastDog);
		await prisma.booking.delete({ where: { id: bookingId } });
		expect(await markAttendance(pastDog, "PRESENT")).toMatchObject({ ok: false, code: "NOT_FOUND" });
	});

	it("refuses a mark that isn't PRESENT, ABSENT or null, and changes nothing", async () => {
		for (const bad of ["LATE", "present", "", "ADMIN"]) {
			expect(await markAttendance(pastDog, bad as unknown as Mark)).toMatchObject({ ok: false, code: "VALIDATION" });
		}
		expect((await row(pastDog)).attendance).toBeNull();
	});
});
