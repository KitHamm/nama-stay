import { config } from "dotenv";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/client/client";

config({ path: ".env.local", quiet: true });

// The seed runs outside Next, so it builds its own client (the app singleton uses the "@/" alias).
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

// Demo-only credentials: this is a public portfolio demo with no real data. The demo-auth feature adds the
// one-click logins and the per-visitor sandbox owners on top of this.
const DEMO_PASSWORD = "nama-stay-demo";

async function main() {
	const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);
	await prisma.user.upsert({
		where: { email: "admin@nama-stay.demo" },
		update: {},
		create: { email: "admin@nama-stay.demo", name: "Studio Admin", passwordHash, role: "ADMIN" },
	});
}

main()
	.catch((error) => {
		console.error(error);
		process.exitCode = 1;
	})
	.finally(() => prisma.$disconnect());
