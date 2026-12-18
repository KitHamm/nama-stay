import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";
import { getWorkerCount } from "./__tests__/utils/env.mts";

export default defineConfig({
	resolve: {
		alias: {
			"@": fileURLToPath(new URL("./", import.meta.url)),
			"server-only": fileURLToPath(new URL("./__tests__/utils/server-only.ts", import.meta.url)),
		},
	},
	test: {
		environment: "node",
		include: ["__tests__/integration/**/*.test.ts"],
		globalSetup: ["./__tests__/utils/global-setup.ts"],
		setupFiles: ["./__tests__/utils/worker-db-setup.ts"],
		maxWorkers: getWorkerCount(),
		fileParallelism: true,
	},
});
