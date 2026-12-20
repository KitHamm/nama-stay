import bcrypt from "bcryptjs";
import { prisma, type LoginAttemptKind, type Role } from "@/lib/prisma";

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

// A bare demo session (no logins). expiresAt defaults to 24 hours from now.
export async function createDemoSession(overrides: { ipHash?: string; createdAt?: Date; expiresAt?: Date } = {}) {
	counter += 1;
	const createdAt = overrides.createdAt ?? new Date();
	return prisma.demoSession.create({
		data: {
			ipHash: overrides.ipHash ?? `iphash${counter}`,
			createdAt,
			expiresAt: overrides.expiresAt ?? new Date(createdAt.getTime() + 24 * 60 * 60 * 1000),
		},
	});
}

// Fills every required column so a test states only what it cares about. Without a demoSessionId it makes its own
// demo session (every login belongs to one).
export async function createUser(
	overrides: { email?: string; name?: string; role?: Role; password?: string; demoSessionId?: string } = {},
) {
	counter += 1;
	const demoSessionId = overrides.demoSessionId ?? (await createDemoSession()).id;
	return prisma.user.create({
		data: {
			email: overrides.email ?? `user${counter}@example.test`,
			name: overrides.name ?? `User ${counter}`,
			role: overrides.role ?? "OWNER",
			passwordHash: await bcrypt.hash(overrides.password ?? "password", 4),
			demoSessionId,
		},
	});
}

// An owner and an admin sharing one demo session, as the demo creation makes them.
export async function createDemoPair(overrides: { password?: string; expiresAt?: Date; ipHash?: string } = {}) {
	const demoSession = await createDemoSession({ expiresAt: overrides.expiresAt, ipHash: overrides.ipHash });
	const owner = await createUser({ role: "OWNER", demoSessionId: demoSession.id, password: overrides.password });
	const admin = await createUser({ role: "ADMIN", demoSessionId: demoSession.id, password: overrides.password });
	return { demoSession, owner, admin };
}

export async function createLoginAttempt(overrides: { kind?: LoginAttemptKind; email?: string; ipHash?: string; createdAt?: Date } = {}) {
	return prisma.loginAttempt.create({
		data: {
			kind: overrides.kind ?? "FAILED_SIGN_IN",
			email: overrides.email ?? "someone@example.test",
			ipHash: overrides.ipHash ?? "iphash-x",
			createdAt: overrides.createdAt ?? new Date(),
		},
	});
}
