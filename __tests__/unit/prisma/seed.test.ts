import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("seed", () => {
	const source = readFileSync("prisma/seed.ts", "utf8");

	it("creates no users and no seeded admin", () => {
		expect(source).not.toMatch(/user\.(create|upsert|createMany)/);
		expect(source).not.toContain("admin@nama-stay.demo");
		expect(source).not.toContain("bcrypt");
	});
});
