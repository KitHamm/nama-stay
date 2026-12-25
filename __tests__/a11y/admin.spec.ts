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

	test("special sessions: the tab, both dialogs, the timetable section and a booking page", async ({ page }) => {
		await switchToAdmin(page);
		await page.goto("/admin/classes");
		await page.getByRole("tab", { name: "Special sessions" }).click();
		await expect(page.getByRole("table", { name: "Special sessions" })).toBeVisible();
		await expectNoViolations(page);
		await page.getByRole("button", { name: "Add special session" }).click();
		await expect(page.getByRole("dialog", { name: "Add special session" })).toBeVisible();
		await expectNoViolations(page);
		await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
		// The seeded special has dogs booked, so this is the title and note form.
		await page.getByRole("button", { name: /^Edit\s*The Long Lie Down/ }).click();
		await expect(page.getByRole("dialog", { name: "Edit special session" })).toBeVisible();
		await expectNoViolations(page);

		await page.goto("/");
		await openDrawer(page);
		await page.getByRole("dialog", { name: "Menu" }).getByRole("button", { name: "Switch to dog owner" }).click();
		await expect(page).toHaveURL(/\/(account|timetable)$/);
		await page.goto("/timetable");
		const specials = page.getByRole("region", { name: "Special sessions" });
		await expect(specials.getByRole("heading", { name: "The Long Lie Down" })).toBeVisible();
		await expectNoViolations(page);
		await specials.getByRole("link", { name: /^Book/ }).click();
		await expect(page.getByRole("heading", { name: "The Long Lie Down" })).toBeVisible();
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

	test("cancelling a session: the dialog, and every page that shows it cancelled", async ({ page }) => {
		const switchTo = async (name: string, url: RegExp) => {
			await page.goto("/");
			await openDrawer(page);
			await page.getByRole("dialog", { name: "Menu" }).getByRole("button", { name }).click();
			await expect(page).toHaveURL(url);
		};

		await createDemo(page);
		await page.goto("/timetable");
		// A session from the week, not the Special sessions section above it: the week is checked for it once cancelled.
		await page.locator('section:not([aria-labelledby="special-sessions"])').getByRole("link", { name: /^Book/ }).first().click();
		await expect(page.getByRole("group", { name: "Which dogs are coming?" })).toBeVisible();
		const sessionId = new URL(page.url()).pathname.split("/").pop();
		await page.getByRole("checkbox", { name: /Biscuit/ }).check();
		await page.getByRole("button", { name: /^Confirm booking/ }).click();
		await expect(page).toHaveURL(/\/account$/);

		await switchTo("Switch to studio admin", /\/admin$/);
		await page.goto(`/admin/sessions/${sessionId}`);
		await page.getByRole("button", { name: "Cancel session" }).click();
		const dialog = page.getByRole("dialog", { name: "Cancel this session?" });
		await expect(dialog).toBeVisible();
		await expectNoViolations(page);
		await dialog.getByRole("button", { name: "Keep session" }).click();
		await expect(dialog).toBeHidden();
		await page.getByRole("button", { name: "Cancel session" }).click();
		await dialog.getByRole("button", { name: "Cancel session" }).click();

		// The message survives the page re-rendering as cancelled, and has focus. It is the only banner saying so.
		await expect(page.getByRole("button", { name: "Cancel session" })).toHaveCount(0);
		await expect(page.locator("[tabindex]:focus")).toContainText("Session cancelled.");
		await expect(page.getByText("This session was cancelled.")).toHaveCount(0);
		await expectNoViolations(page);
		// After a reload the success message is gone, and the page says it was cancelled.
		await page.reload();
		await expect(page.getByText("This session was cancelled.")).toBeVisible();
		await expect(page.getByText("Session cancelled.", { exact: true })).toHaveCount(0);
		await expectNoViolations(page);
		await page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link").click();
		await expect(page.getByRole("link", { name: /Cancelled/ })).toBeVisible();
		await expectNoViolations(page);

		await switchTo("Switch to dog owner", /\/(account|timetable)$/);
		await page.goto("/timetable");
		await expect(page.getByRole("heading", { name: "The next seven days", level: 1 })).toBeVisible();
		await expect(page).toHaveURL(/\/timetable$/);
		await expect(page.getByText("Cancelled", { exact: true })).toBeVisible();
		await expectNoViolations(page);
		await page.goto("/account");
		await expect(page.getByRole("table", { name: "Upcoming" }).getByText("Cancelled", { exact: true })).toBeVisible();
		await expectNoViolations(page);
		await page.goto(`/book/${sessionId}`);
		await expect(page.getByText("This session has been cancelled.")).toBeVisible();
		await expect(page.getByRole("checkbox")).toHaveCount(0);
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
