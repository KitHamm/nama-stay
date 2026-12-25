import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;

// The accessibility check (description: axe on every public page at desktop and 375px, Chromium only). The test writer
// adds the specs in __tests__/a11y/.
export default defineConfig({
	testDir: "./__tests__/a11y",
	testMatch: "**/*.spec.ts",
	fullyParallel: true,
	forbidOnly: true,
	retries: 0,
	workers: 2,
	// list, not the default html reporter, which opens a browser on failure.
	reporter: "list",
	use: {
		baseURL: `http://localhost:${PORT}`,
		// The drawer and hero animations finish at once, so axe never measures a half-faded colour.
		reducedMotion: "reduce",
	},
	projects: [
		{ name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } },
		{
			name: "phone",
			use: {
				...devices["Desktop Chrome"],
				viewport: { width: 375, height: 812 },
				isMobile: true,
				hasTouch: true,
				deviceScaleFactor: 2,
			},
		},
	],
	webServer: {
		command: "node scripts/a11y-server.mjs",
		// A production build runs first. Playwright waits for Next's "Ready in" line, not for the port.
		wait: { stdout: /Ready in/ },
		timeout: 300_000,
		stderr: "pipe",
	},
});
