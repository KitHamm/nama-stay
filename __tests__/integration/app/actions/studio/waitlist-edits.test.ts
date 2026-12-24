import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Slot edits, removals and duration changes keep a session that only has a waitlist, as they keep a booked one.

const { auth } = vi.hoisted(() => ({ auth: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/auth", () => ({ auth }));
vi.mock("next-auth", () => ({ CredentialsSignin: class CredentialsSignin extends Error {} }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const { prisma } = await import("@/lib/prisma");
const { updateSlot, removeSlot } = await import("@/app/actions/studio/slots");
const { updateClassType } = await import("@/app/actions/studio/class-types");
const { resetDatabase } = await import("../../../../utils/db");
const { NOW, classTypeValues, clearUpcomingBookings, formData, sessionFor } = await import("../../../../utils/studio");
const { addEntry, at, makeWaitlistStudio } = await import("../../../../utils/waitlist");
type Studio = Awaited<ReturnType<typeof makeWaitlistStudio>>;

describe("studio edits and the waitlist", () => {
	let studio: Studio;

	beforeEach(async () => {
		vi.clearAllMocks();
		await resetDatabase();
		vi.useFakeTimers({ toFake: ["Date"] });
		vi.setSystemTime(NOW);
		studio = await makeWaitlistStudio("ip-1");
		auth.mockResolvedValue(sessionFor(studio, "ADMIN"));
	});
	afterEach(() => vi.useRealTimers());

	/** A slot with no upcoming bookings, its first upcoming session given one waitlist entry and nothing else. */
	async function slotWithWaitlist(until: Date | null = null) {
		const slot = await prisma.weeklySlot.findFirstOrThrow({
			where: { demoSessionId: studio.demoSessionId, archivedAt: null },
			include: { classType: true },
		});
		await clearUpcomingBookings(studio, slot.classTypeId);
		const sessions = await prisma.classSession.findMany({
			where: { weeklySlotId: slot.id, startsAt: { gt: NOW } },
			orderBy: { startsAt: "asc" },
		});
		await addEntry(studio, sessions[0].id, studio.biscuit, { until });
		return { slot, kept: sessions[0], others: sessions.slice(1) };
	}

	it.each([
		["waiting dog", null],
		["held spot", at(2)],
	])("removing a slot keeps a session with only a %s", async (_label, until) => {
		const { slot, kept, others } = await slotWithWaitlist(until);

		expect(await removeSlot(slot.id)).toMatchObject({ ok: true });

		expect(await prisma.classSession.findUnique({ where: { id: kept.id } })).not.toBeNull();
		expect(await prisma.classSession.count({ where: { id: { in: others.map((s) => s.id) } } })).toBe(0);
		expect(await prisma.waitlistEntry.count()).toBe(1);
	});

	it("editing a slot keeps a session with a waitlist at its old time", async () => {
		const { slot, kept } = await slotWithWaitlist();

		const result = await updateSlot(
			slot.id,
			undefined,
			formData({ weekday: slot.weekday, startTime: "06:05", classTypeId: slot.classTypeId, instructorId: slot.instructorId }),
		);

		expect(result).toMatchObject({ ok: true });
		const after = await prisma.classSession.findUniqueOrThrow({ where: { id: kept.id } });
		expect(after.startsAt).toEqual(kept.startsAt);
		expect(after.endsAt).toEqual(kept.endsAt);
		expect(await prisma.waitlistEntry.count()).toBe(1);
	});

	it("a duration change skips a session with a waitlist and changes the others", async () => {
		const { slot, kept, others } = await slotWithWaitlist();
		const type = slot.classType;
		const minutes = type.durationMinutes + 5;

		const result = await updateClassType(
			type.id,
			undefined,
			formData(
				classTypeValues({
					name: type.name,
					blurb: type.blurb,
					whoFor: type.whoFor ?? "",
					ownerNote: type.ownerNote ?? "",
					durationMinutes: String(minutes),
					capacity: String(type.capacity),
				}),
			),
		);

		expect(result).toMatchObject({ ok: true });
		expect((await prisma.classSession.findUniqueOrThrow({ where: { id: kept.id } })).endsAt).toEqual(kept.endsAt);
		const changed = await prisma.classSession.findUniqueOrThrow({ where: { id: others[0].id } });
		expect(changed.endsAt.getTime() - changed.startsAt.getTime()).toBe(minutes * 60_000);
	});
});
