import { expect, test } from "@playwright/test";
import { createDemo, expectNoViolations, ipFor, isPhone, openDrawer } from "./helpers";

// Each test creates its own demo, from its own X-Real-IP (the app allows 5 demos per IP per hour).
test.describe("signed in", () => {
	test.beforeEach(async ({ context }, testInfo) => {
		await context.setExtraHTTPHeaders({ "X-Real-IP": ipFor(testInfo, "signed-in") });
	});

	test("Home as owner: header, and the drawer on the phone", async ({ page }, testInfo) => {
		await createDemo(page);
		await page.goto("/");
		await expect(page.getByRole("navigation", { name: "Main" }).or(page.getByRole("button", { name: "Open menu" }))).toBeVisible();
		await expectNoViolations(page);
		if (isPhone(testInfo)) {
			await openDrawer(page);
			await expect(page.getByRole("dialog", { name: "Menu" }).getByRole("link", { name: "My account" })).toBeVisible();
			await expectNoViolations(page);
		}
	});

	test("/account as owner", async ({ page }) => {
		await createDemo(page);
		await page.goto("/account");
		await expect(page.locator("h1").first()).toBeVisible();
		await expectNoViolations(page);
	});

	test("Home and /admin as admin, with the compact footer on admin", async ({ page }, testInfo) => {
		await createDemo(page);
		// The header re-reads the session on a fresh navigation.
		await page.goto("/");
		if (isPhone(testInfo)) {
			await openDrawer(page);
			await page.getByRole("dialog", { name: "Menu" }).getByRole("button", { name: "Switch to studio admin" }).click();
		} else {
			await page.getByRole("button", { name: "Switch to studio admin" }).click();
		}
		await expect(page).toHaveURL(/\/admin$/);
		await page.goto("/");
		await expect(page.getByRole("link", { name: "Studio admin" }).first()).toBeAttached();
		await expectNoViolations(page);
		if (isPhone(testInfo)) {
			await openDrawer(page);
			await expect(page.getByRole("dialog", { name: "Menu" }).getByRole("link", { name: "Public site" })).toBeVisible();
			await expectNoViolations(page);
			await page.keyboard.press("Escape");
		}
		await page.goto("/admin");
		await expect(page.getByRole("heading", { name: "Studio", exact: true })).toHaveCount(0);
		await expectNoViolations(page);
	});
});

test.describe("the drawer by keyboard (phone)", () => {
	test.beforeEach(async ({ context }, testInfo) => {
		await context.setExtraHTTPHeaders({ "X-Real-IP": ipFor(testInfo, "drawer") });
	});

	test("opens, traps Tab, closes on Escape and returns focus to the menu button", async ({ page }, testInfo) => {
		if (!isPhone(testInfo)) return;
		await page.goto("/");
		const menuButton = page.getByRole("button", { name: "Open menu" });
		await menuButton.focus();
		await page.keyboard.press("Enter");
		const dialog = page.getByRole("dialog", { name: "Menu" });
		await expect(dialog).toBeVisible();
		for (let i = 0; i < 12; i++) {
			await page.keyboard.press("Tab");
			// A modal dialog keeps focus off the page behind: it is in the dialog, or has left to the browser (body).
			expect(
				await page.evaluate(() => {
					const active = document.activeElement;
					return active === document.body || active?.closest("dialog") != null;
				}),
			).toBe(true);
		}
		await page.keyboard.press("Escape");
		await expect(dialog).toBeHidden();
		await expect(menuButton).toBeFocused();
	});

	test("closes with the close button and when a link is followed", async ({ page }, testInfo) => {
		if (!isPhone(testInfo)) return;
		await page.goto("/");
		await openDrawer(page);
		await page.getByRole("button", { name: "Close menu" }).click();
		await expect(page.getByRole("dialog", { name: "Menu" })).toBeHidden();
		await openDrawer(page);
		await page.getByRole("dialog", { name: "Menu" }).getByRole("link", { name: "FAQ" }).click();
		await expect(page).toHaveURL(/\/faq$/);
		await expect(page.getByRole("dialog", { name: "Menu" })).toBeHidden();
	});
});
