import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

export const credentialsSchema = z.object({
	email: z.string().trim().max(254).toLowerCase().email(),
	password: z.string().min(1).max(128),
});

// Compared against when the email is unknown, so a missing account costs the same time as a wrong password.
const DUMMY_HASH = "$2b$12$CwTycUXWue0Thq9StjUM0uJ8a8zMZkGZ1v2C5W8L0w0Yy8mX0nq6e";

/** Credentials provider's authorize: returns the user to sign in, or null for any bad input or wrong login. */
export async function authorize(raw: unknown) {
	const parsed = credentialsSchema.safeParse(raw);
	if (!parsed.success) return null;
	const user = await prisma.user.findUnique({ where: { email: parsed.data.email } });
	const valid = await bcrypt.compare(parsed.data.password, user?.passwordHash ?? DUMMY_HASH);
	if (!user || !valid) return null;
	return { id: user.id, email: user.email, name: user.name, role: user.role };
}
