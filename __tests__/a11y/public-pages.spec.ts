import { expect, test } from "@playwright/test";
import { expectNoViolations, isPhone, openDrawer } from "./helpers";

const PAGES = ["/", "/classes", "/instructors", "/gallery", "/faq", "/contact", "/demo-notice", "/accessibility", "/sign-in"];

test.describe("public pages, signed out", () => {
	for (const path of PAGES) {
		test(`no axe violations on ${path}`, async ({ page }) => {
			await page.goto(path);
			await expect(page.locator("h1").first()).toBeVisible();
			await expectNoViolations(page);
		});
	}

	test("no axe violations on /faq with an answer open", async ({ page }) => {
		await page.goto("/faq");
		await page.locator("details summary").first().click();
		await expect(page.locator("details[open]")).toHaveCount(1);
		await expectNoViolations(page);
	});

	test("no axe violations on the 404 page", async ({ page }) => {
		const response = await page.goto("/no-such-page");
		expect(response?.status()).toBe(404);
		await expect(page.getByRole("heading", { level: 1, name: "This page is not on the mat." })).toBeVisible();
		await expectNoViolations(page);
	});

	test("each page has one h1, a main landmark and a skip link", async ({ page }) => {
		for (const path of PAGES) {
			await page.goto(path);
			await expect(page.locator("h1")).toHaveCount(1);
			await expect(page.locator("main")).toHaveCount(1);
			await expect(page.getByRole("link", { name: "Skip to main content" })).toHaveCount(1);
		}
	});

	test("no axe violations with the drawer open (phone)", async ({ page }, testInfo) => {
		// The drawer exists only on the phone layout.
		if (!isPhone(testInfo)) return;
		await page.goto("/");
		await openDrawer(page);
		await expectNoViolations(page);
	});
});

test.describe("responses", () => {
	test("every response carries X-Robots-Tag and the page says noindex", async ({ page, request }) => {
		const response = await request.get("/");
		expect(response.headers()["x-robots-tag"]).toBe("noindex, nofollow");
		await page.goto("/classes");
		await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
	});

	test("robots.txt allows crawling and lists no sitemap", async ({ request }) => {
		const body = await (await request.get("/robots.txt")).text();
		expect(body).toMatch(/Allow: \//);
		expect(body).not.toMatch(/Disallow: \//);
		expect(body).not.toMatch(/Sitemap/i);
	});
});
