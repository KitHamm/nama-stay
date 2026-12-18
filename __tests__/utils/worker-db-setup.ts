import { config } from "dotenv";
import { assertTestDatabase } from "./env.mts";

config({ path: ".env.local", quiet: true });

// Points this worker's DATABASE_URL at its own clone, so one worker's resetDatabase() can't wipe another's rows.
const base = new URL(assertTestDatabase(process.env.TEST_DATABASE_URL));
const baseName = base.pathname.replace(/^\//, "").replace(/[_-]test$/, "");
base.pathname = `/${baseName}_w${process.env.VITEST_POOL_ID ?? "1"}_test`;
process.env.DATABASE_URL = assertTestDatabase(base.toString());
