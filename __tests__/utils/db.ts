import bcrypt from "bcryptjs";
import { prisma, type Role } from "@/lib/prisma";

// Truncates every table; call in beforeEach. Safe only because the guard in env.ts limits this to test databases.
export async function resetDatabase() {
	const tables = await prisma.$queryRaw<
		{ tablename: string }[]
	>`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
	if (tables.length === 0) return;
	const list = tables.map((t) => `"${t.tablename}"`).join(", ");
	await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`);
}

let counter = 0;

// Fills every required column so a test states only what it cares about.
export async function createUser(overrides: { email?: string; name?: string; role?: Role; password?: string } = {}) {
	counter += 1;
	return prisma.user.create({
		data: {
			email: overrides.email ?? `user${counter}@example.test`,
			name: overrides.name ?? `User ${counter}`,
			role: overrides.role ?? "OWNER",
			passwordHash: await bcrypt.hash(overrides.password ?? "password", 4),
		},
	});
}
