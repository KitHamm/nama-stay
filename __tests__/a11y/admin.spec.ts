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

	test("the waitlist: a full booking page, My bookings, and the admin session page", async ({ page }) => {
		await createDemo(page);
		await page.goto("/timetable");
		await page
			.getByRole("link", { name: /^Join waitlist/ })
			.first()
			.click();
		await expect(page.getByRole("group", { name: "Which dogs should wait?" })).toBeVisible();
		const sessionId = new URL(page.url()).pathname.split("/").pop();
		await expectNoViolations(page);
		await page.getByRole("checkbox", { name: /Biscuit/ }).check();
		await page.getByRole("button", { name: "Join waitlist" }).click();
		await expect(page).toHaveURL(/\/account$/);
		await expect(page.getByRole("table", { name: "Waitlist" })).toBeVisible();
		await expectNoViolations(page);

		await page.goto("/");
		await openDrawer(page);
		await page.getByRole("dialog", { name: "Menu" }).getByRole("button", { name: "Switch to studio admin" }).click();
		await expect(page).toHaveURL(/\/admin$/);
		await page.goto(`/admin/sessions/${sessionId}`);
		await expect(page.getByRole("table", { name: "Waitlist" })).toBeVisible();
		await expectNoViolations(page);
		await page
			.getByRole("button", { name: /^Cancel booking/ })
			.first()
			.click();
		await expect(page.getByRole("dialog", { name: "Cancel this booking?" })).toBeVisible();
		await expectNoViolations(page);
		await page.getByRole("dialog").getByRole("button", { name: "Cancel booking" }).click();
		await expect(page.getByText(/A spot is held for Biscuit until/).first()).toBeVisible();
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
