import { expect, test, type Page } from "@playwright/test";
import { createDemo, expectNoViolations, ipFor, openDrawer } from "./helpers";

async function switchToAdmin(page: Page) {
	await createDemo(page);
	await page.goto("/");
	await openDrawer(page);
	await page.getByRole("dialog", { name: "Menu" }).getByRole("button", { name: "Switch to studio admin" }).click();
	await expect(page).toHaveURL(/\/admin$/);
}

// Each test creates its own demo, from its own X-Real-IP (the app allows 5 demos per IP per hour).
test.describe("admin pages", () => {
	test.beforeEach(async ({ context }, testInfo) => {
		await context.setExtraHTTPHeaders({ "X-Real-IP": ipFor(testInfo, "admin") });
	});

	test("/admin, the week view", async ({ page }) => {
		await switchToAdmin(page);
		await expect(page.getByRole("heading", { name: "Timetable", level: 1 })).toBeVisible();
		await expectNoViolations(page);
	});

	test("/admin/classes, both tabs and an open dialog", async ({ page }) => {
		await switchToAdmin(page);
		await page.goto("/admin/classes");
		await expect(page.getByRole("heading", { name: "Classes and schedule", level: 1 })).toBeVisible();
		await expectNoViolations(page);
		await page.getByRole("tab", { name: "Weekly schedule" }).click();
		await expect(page.getByRole("tabpanel")).toBeVisible();
		await expectNoViolations(page);
		await page.getByRole("tab", { name: "Class types" }).click();
		await page.getByRole("button", { name: "Add class type" }).click();
		await expect(page.getByRole("dialog")).toBeVisible();
		await expectNoViolations(page);
	});

	test("a session page", async ({ page }) => {
		await switchToAdmin(page);
		await page
			.getByRole("link", { name: /booked/ })
			.first()
			.click();
		await expect(page.getByText("Capacity", { exact: true })).toBeVisible();
		await expectNoViolations(page);
	});
});
