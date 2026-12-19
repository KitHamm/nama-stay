import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { createDemoSession } from "@/lib/demo/create-demo-session";
import * as cloneTemplate from "@/lib/studio/clone-template";
import { STUDIO_TEMPLATE } from "@/lib/studio/template";
import { resetDatabase } from "../../../utils/db";

const REGULARS = STUDIO_TEMPLATE.regulars.length;

async function create(ipHash = "ip-1") {
	const result = await createDemoSession(ipHash, new Date("2026-12-19T12:00:00Z"));
	if (result.status !== "created") throw new Error("expected created");
	return result.demoSessionId;
}

describe("starter dogs", () => {
	beforeEach(async () => {
		await resetDatabase();
	});

	it("gives the owner Biscuit then Juniper with the description's details", async () => {
		const demoSessionId = await create();
		const owner = await prisma.user.findFirstOrThrow({ where: { demoSessionId, role: "OWNER" } });
		const dogs = await prisma.dog.findMany({ where: { ownerUserId: owner.id }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
		expect(dogs.map((d) => [d.name, d.breed, d.ageYears, d.notes, d.avatar])).toEqual([
			["Biscuit", "Beagle", 6, "Prefers the corner mat. Food-motivated, so keep snacks out of sight.", 0],
			["Juniper", "Border Collie", 1, "Keen. Rolls over early and often.", 3],
		]);
		for (const dog of dogs) {
			expect(dog.demoSessionId).toBe(demoSessionId);
			expect(dog.removedAt).toBeNull();
			expect(dog.ownerName).toBeNull();
		}
		expect(dogs[0].createdAt.getTime()).toBeLessThan(dogs[1].createdAt.getTime());
	});

	it("gives the admin login no dogs", async () => {
		const demoSessionId = await create();
		const admin = await prisma.user.findFirstOrThrow({ where: { demoSessionId, role: "ADMIN" } });
		expect(await prisma.dog.count({ where: { ownerUserId: admin.id } })).toBe(0);
		// The owner's two starter dogs plus the template's 12 regulars' dogs.
		expect(await prisma.dog.count()).toBe(2 + REGULARS);
	});

	it("gives each demo its own two dogs and its own regulars", async () => {
		await create("ip-1");
		await create("ip-2");
		expect(await prisma.dog.count()).toBe(2 * (2 + REGULARS));
		expect(await prisma.dog.count({ where: { ownerUserId: { not: null } } })).toBe(4);
		expect(await prisma.dog.groupBy({ by: ["demoSessionId"], _count: true }).then((g) => g.map((x) => x._count))).toEqual([
			2 + REGULARS,
			2 + REGULARS,
		]);
	});

	it("leaves no demo session, logins or dogs when creating the dogs fails", async () => {
		const spy = vi.spyOn(cloneTemplate, "createStarterDogs").mockRejectedValueOnce(new Error("db down"));
		try {
			await expect(createDemoSession("ip-fail", new Date())).rejects.toThrow("db down");
		} finally {
			spy.mockRestore();
		}
		expect(await prisma.demoSession.count()).toBe(0);
		expect(await prisma.user.count()).toBe(0);
		expect(await prisma.dog.count()).toBe(0);
	});

	it("deleting the demo session deletes its dogs", async () => {
		const demoSessionId = await create();
		const other = await create("ip-2");
		await prisma.demoSession.delete({ where: { id: demoSessionId } });
		expect(await prisma.dog.count({ where: { demoSessionId } })).toBe(0);
		expect(await prisma.dog.count({ where: { demoSessionId: other } })).toBe(2 + REGULARS);
	});

	it("deleting the owner login deletes its dogs", async () => {
		const demoSessionId = await create();
		const owner = await prisma.user.findFirstOrThrow({ where: { demoSessionId, role: "OWNER" } });
		await prisma.user.delete({ where: { id: owner.id } });
		// Only the owner's dogs go; the studio regulars have no login.
		expect(await prisma.dog.count({ where: { ownerUserId: { not: null } } })).toBe(0);
		expect(await prisma.dog.count()).toBe(REGULARS);
	});

	it("requires a demo session id on a dog", async () => {
		await expect(prisma.dog.create({ data: { name: "X", breed: "Y", ageYears: 1, avatar: 0 } as never })).rejects.toThrow();
	});

	it("allows a studio regular's dog with no login and an owner name", async () => {
		const demoSessionId = await create();
		const dog = await prisma.dog.create({
			data: { demoSessionId, ownerName: "Pat Quill", name: "Basil", breed: "Terrier", ageYears: 4, avatar: 2 },
		});
		expect(dog.ownerUserId).toBeNull();
		expect(dog.ownerName).toBe("Pat Quill");
	});
});
