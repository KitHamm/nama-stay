import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/client/client";

export { Attendance, LoginAttemptKind, Role, Weekday } from "@/generated/client/enums";

// Dev singleton so hot reloads don't open a new pool each time.
const globalForPrisma = globalThis as unknown as { prisma: PrismaClient };

// DATABASE_URL is read when the client is first created, not at import time of unrelated code paths.
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });

export const prisma = globalForPrisma.prisma ?? new PrismaClient({ adapter });
if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;

export function isPrismaError(error: unknown, code: string): boolean {
	return typeof error === "object" && error !== null && "code" in error && (error as { code: unknown }).code === code;
}
