import "server-only";
import { isDalError, requireOwner } from "@/lib/dal";
import { prisma } from "@/lib/prisma";

export type OwnerDog = { id: string; name: string; breed: string; ageYears: number; notes: string | null; avatar: number };

export const OWNER_DOG_SELECT = { id: true, name: true, breed: true, ageYears: true, notes: true, avatar: true } as const;

// The signed-in owner's live dogs, from the session and never from input. Pages gate with requireOwnerPage before calling
// these, so a missing owner here is a bug: fail closed by throwing (the error boundary shows it).
async function ownerScope() {
	const session = await requireOwner();
	if (isDalError(session)) throw new Error("Dog reads need a signed-in owner");
	return { demoSessionId: session.user.demoSessionId, ownerUserId: session.user.id, removedAt: null };
}

/** The owner's live dogs, oldest first. */
export async function listOwnerDogs(): Promise<OwnerDog[]> {
	const where = await ownerScope();
	return prisma.dog.findMany({ where, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: OWNER_DOG_SELECT });
}

export async function countOwnerDogs(): Promise<number> {
	const where = await ownerScope();
	return prisma.dog.count({ where });
}

/** One of the owner's live dogs, or null when it is removed, missing or not theirs (all look the same). */
export async function findOwnerDog(id: string): Promise<OwnerDog | null> {
	const where = await ownerScope();
	return prisma.dog.findFirst({ where: { ...where, id }, select: OWNER_DOG_SELECT });
}
