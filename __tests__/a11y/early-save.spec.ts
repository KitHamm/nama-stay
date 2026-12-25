import { expect, test, type Page } from "@playwright/test";
import { createDemo, ipFor } from "./helpers";

/** Holds back the app's scripts until released, so the page can be used before React has started. */
async function holdScripts(page: Page) {
	let release: () => void = () => undefined;
	const released = new Promise<void>((resolve) => (release = resolve));
	let held = 0;
	await page.route(/\/_next\/static\/.*\.js(\?.*)?$/, async (route) => {
		held += 1;
		await released;
		await route.continue();
	});
	return { release, held: () => held };
}

/** True once React has taken over the dog form. */
function isHydrated(page: Page) {
	return page.locator("#dog-name").evaluate((input) => Object.keys(input).some((key) => key.startsWith("__react")));
}

/** Opens Add a dog with its scripts held, and records every navigation made from then on. */
async function openBeforeReady(page: Page) {
	const scripts = await holdScripts(page);
	await page.goto("/dogs/new", { waitUntil: "commit" });
	await expect(page.getByRole("button", { name: "Add dog" })).toBeVisible();
	const navigations: string[] = [];
	page.on("request", (request) => {
		if (request.isNavigationRequest()) navigations.push(request.url());
	});
	return { scripts, navigations };
}

async function fillDog(page: Page, age: string) {
	await page.getByLabel(/^Name/).fill("Rex");
	await page.getByLabel(/^Breed/).fill("Lab");
	await page.getByLabel(/^Age in years/).fill(age);
	await page.getByLabel(/^Notes/).fill("Shy of hats.");
	await page.getByRole("radio", { name: "Avatar 6" }).check();
}

async function expectEntered(page: Page, age: string) {
	await expect(page.getByLabel(/^Name/)).toHaveValue("Rex");
	await expect(page.getByLabel(/^Breed/)).toHaveValue("Lab");
	await expect(page.getByLabel(/^Age in years/)).toHaveValue(age);
	await expect(page.getByLabel(/^Notes/)).toHaveValue("Shy of hats.");
	await expect(page.getByRole("radio", { name: "Avatar 6" })).toBeChecked();
}

async function expectAdded(page: Page) {
	await expect(page).toHaveURL(/\/dogs$/);
	await expect(page.getByRole("heading", { name: "Rex" })).toBeVisible();
	await page.getByRole("link", { name: /^Edit\s*Rex$/ }).click();
	await expect(page.getByRole("heading", { name: "Edit Rex" })).toBeVisible();
	await expectEntered(page, "4");
}

test.describe("saving a dog before the page is ready", () => {
	test.beforeEach(async ({ context }, testInfo) => {
		await context.setExtraHTTPHeaders({ "X-Real-IP": ipFor(testInfo, "early-save") });
	});

	test("a refused early save keeps what was entered, and puts none of it in the URL", async ({ page }) => {
		await createDemo(page);
		const { scripts, navigations } = await openBeforeReady(page);
		await fillDog(page, "two");
		await page.getByRole("button", { name: "Add dog" }).click();

		expect(scripts.held()).toBeGreaterThan(0);
		expect(await isHydrated(page)).toBe(false);
		await expect(page).toHaveURL(/\/dogs\/new$/);
		await expectEntered(page, "two");

		scripts.release();
		await expect(page.getByText("There is 1 problem with this form.")).toBeVisible();
		await expect(page.getByRole("link", { name: "Enter a whole number from 0 to 30." })).toBeVisible();
		await expectEntered(page, "two");
		await expect(page).toHaveURL(/\/dogs\/new$/);
		expect(navigations).toEqual([]);

		await page.getByLabel(/^Age in years/).fill("4");
		await page.getByRole("button", { name: "Add dog" }).click();
		await expectAdded(page);
	});

	test("a valid early save adds the dog without another press", async ({ page }) => {
		await createDemo(page);
		const { scripts, navigations } = await openBeforeReady(page);
		await fillDog(page, "4");
		await page.getByRole("button", { name: "Add dog" }).click();

		expect(scripts.held()).toBeGreaterThan(0);
		expect(await isHydrated(page)).toBe(false);
		expect(navigations).toEqual([]);

		scripts.release();
		await expectAdded(page);
	});
});
