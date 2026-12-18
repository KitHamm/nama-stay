import type { DefaultSession } from "next-auth";
import type { Role } from "@/lib/prisma";

declare module "next-auth" {
	interface User {
		role?: Role;
		demoSessionId?: string;
		/** The demo session's expiresAt, in epoch milliseconds. */
		demoExpiresAt?: number;
	}
	interface Session {
		user: { id: string; role: Role; demoSessionId: string } & DefaultSession["user"];
		/** Set (with no user) when the visitor's demo session has expired, so pages can say why they are signed out. */
		demoExpired?: boolean;
	}
}

declare module "@auth/core/jwt" {
	interface JWT {
		userId?: string;
		role?: Role;
		demoSessionId?: string;
		demoExpiresAt?: number;
		demoExpired?: boolean;
		checkedAt?: number;
	}
}
