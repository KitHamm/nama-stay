import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { createUser, resetDatabase } from "../utils/db";

describe("database", () => {
	beforeEach(async () => {
		await resetDatabase();
	});

	it("stores and reads a user", async () => {
		const user = await createUser({ role: "ADMIN" });
		const found = await prisma.user.findUnique({ where: { id: user.id } });
		expect(found?.role).toBe("ADMIN");
	});
});
