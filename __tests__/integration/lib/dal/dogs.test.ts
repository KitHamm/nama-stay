import { beforeEach, describe, expect, it, vi } from "vitest";

const { auth } = vi.hoisted(() => ({ auth: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/auth", () => ({ auth }));
vi.mock("next-auth", () => ({ CredentialsSignin: class CredentialsSignin extends Error {} }));
vi.mock("next/navigation", () => ({
	redirect: (to: string) => {
		throw new Error(`REDIRECT:${to}`);
	},
}));

const { prisma } = await import("@/lib/prisma");
const { createDemoSession } = await import("@/lib/demo/create-demo-session");
const { countOwnerDogs, findOwnerDog, listOwnerDogs } = await import("@/lib/dal/dogs");
const { resetDatabase } = await import("../../../utils/db");

type Studio = { demoSessionId: string; ownerId: string; adminId: string };

async function makeStudio(ipHash: string): Promise<Studio> {
	const result = await createDemoSession(ipHash);
	if (result.status !== "created") throw new Error("expected created");
	const users = await prisma.user.findMany({ where: { demoSessionId: result.demoSessionId } });
	return {
		demoSessionId: result.demoSessionId,
		ownerId: users.find((u) => u.role === "OWNER")!.id,
		adminId: users.find((u) => u.role === "ADMIN")!.id,
	};
}

const signInAs = (studio: Studio, role: "OWNER" | "ADMIN" = "OWNER") =>
	auth.mockResolvedValue({ user: { id: role === "OWNER" ? studio.ownerId : studio.adminId, role, demoSessionId: studio.demoSessionId } });

describe("dogs DAL against the database", () => {
	let mine: Studio;
	let theirs: Studio;

	beforeEach(async () => {
		vi.clearAllMocks();
		await resetDatabase();
		mine = await makeStudio("ip-1");
		theirs = await makeStudio("ip-2");
		signInAs(mine);
	});

	it("lists the owner's two starter dogs, oldest first, with only the card fields", async () => {
		const dogs = await listOwnerDogs();
		expect(dogs.map((d) => d.name)).toEqual(["Biscuit", "Juniper"]);
		expect(Object.keys(dogs[0]).sort()).toEqual(["ageYears", "avatar", "breed", "id", "name", "notes"]);
	});

	it("lists oldest first by creation time, whatever the insert order", async () => {
		await prisma.dog.deleteMany({ where: { ownerUserId: mine.ownerId } });
		const make = (name: string, createdAt: Date) =>
			prisma.dog.create({
				data: { demoSessionId: mine.demoSessionId, ownerUserId: mine.ownerId, name, breed: "X", ageYears: 1, avatar: 0, createdAt },
			});
		await make("Third", new Date("2026-12-19T12:00:03Z"));
		await make("First", new Date("2026-12-19T12:00:01Z"));
		await make("Second", new Date("2026-12-19T12:00:02Z"));
		expect((await listOwnerDogs()).map((d) => d.name)).toEqual(["First", "Second", "Third"]);
	});

	it("never lists another owner's or another demo's dogs", async () => {
		const ids = (await listOwnerDogs()).map((d) => d.id);
		const theirIds = (await prisma.dog.findMany({ where: { demoSessionId: theirs.demoSessionId } })).map((d) => d.id);
		expect(theirIds.length).toBeGreaterThan(0);
		for (const id of theirIds) expect(ids).not.toContain(id);
	});

	it("never lists a dog under the same demo but another login, or a studio regular's dog", async () => {
		await prisma.dog.create({
			data: { demoSessionId: mine.demoSessionId, ownerUserId: mine.adminId, name: "AdminDog", breed: "X", ageYears: 1, avatar: 0 },
		});
		await prisma.dog.create({
			data: { demoSessionId: mine.demoSessionId, ownerName: "Pat", name: "Regular", breed: "X", ageYears: 1, avatar: 0 },
		});
		expect((await listOwnerDogs()).map((d) => d.name)).toEqual(["Biscuit", "Juniper"]);
		expect(await countOwnerDogs()).toBe(2);
	});

	it("never lists a dog with the owner's id but another demo session id", async () => {
		await prisma.dog.create({
			data: { demoSessionId: theirs.demoSessionId, ownerUserId: mine.ownerId, name: "Stray", breed: "X", ageYears: 1, avatar: 0 },
		});
		expect((await listOwnerDogs()).map((d) => d.name)).toEqual(["Biscuit", "Juniper"]);
		expect(await countOwnerDogs()).toBe(2);
		const stray = await prisma.dog.findFirstOrThrow({ where: { name: "Stray" } });
		expect(await findOwnerDog(stray.id)).toBeNull();
	});

	it("skips removed dogs in the list and the count", async () => {
		await prisma.dog.updateMany({ where: { ownerUserId: mine.ownerId, name: "Biscuit" }, data: { removedAt: new Date() } });
		expect((await listOwnerDogs()).map((d) => d.name)).toEqual(["Juniper"]);
		expect(await countOwnerDogs()).toBe(1);
	});

	it("counts the owner's live dogs", async () => {
		expect(await countOwnerDogs()).toBe(2);
	});

	it("finds one of the owner's live dogs", async () => {
		const biscuit = await prisma.dog.findFirstOrThrow({ where: { ownerUserId: mine.ownerId, name: "Biscuit" } });
		expect(await findOwnerDog(biscuit.id)).toEqual({
			id: biscuit.id,
			name: "Biscuit",
			breed: "Beagle",
			ageYears: 6,
			notes: "Prefers the corner mat. Food-motivated, so keep snacks out of sight.",
			avatar: 0,
		});
	});

	it("returns null for a missing id, a removed dog, another owner's dog and another demo's dog", async () => {
		const removed = await prisma.dog.findFirstOrThrow({ where: { ownerUserId: mine.ownerId, name: "Juniper" } });
		await prisma.dog.update({ where: { id: removed.id }, data: { removedAt: new Date() } });
		const theirDog = await prisma.dog.findFirstOrThrow({ where: { ownerUserId: theirs.ownerId } });
		expect(await findOwnerDog("missing")).toBeNull();
		expect(await findOwnerDog("")).toBeNull();
		expect(await findOwnerDog(removed.id)).toBeNull();
		expect(await findOwnerDog(theirDog.id)).toBeNull();
	});

	it("scopes to whoever is signed in", async () => {
		signInAs(theirs);
		expect((await listOwnerDogs()).map((d) => d.name)).toEqual(["Biscuit", "Juniper"]);
		const mineIds = (await prisma.dog.findMany({ where: { ownerUserId: mine.ownerId } })).map((d) => d.id);
		for (const dog of await listOwnerDogs()) expect(mineIds).not.toContain(dog.id);
	});

	it.each([
		["list", () => listOwnerDogs()],
		["count", () => countOwnerDogs()],
		["find", () => findOwnerDog("x")],
	])("%s fails closed when nobody is signed in, and for the admin", async (_name, read) => {
		auth.mockResolvedValue(null);
		await expect(read()).rejects.toThrow();
		signInAs(mine, "ADMIN");
		await expect(read()).rejects.toThrow();
	});
});
