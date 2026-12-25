import { expect, test, type Locator, type Page } from "@playwright/test";
import { createDemo, expectNoViolations, ipFor, isPhone, openDrawer } from "./helpers";

// What only a real browser can show: the native modal dialog, layout, scrolling and what the network is asked for.

const photoButtons = (page: Page) => page.getByRole("list", { name: "Studio photos" }).getByRole("button");
const viewer = (page: Page) => page.getByRole("dialog", { name: "Photo viewer" });

async function openPhoto(page: Page, n: number) {
	await photoButtons(page)
		.nth(n - 1)
		.click();
	await expect(viewer(page)).toBeVisible();
	await expect(viewer(page).getByText(`${n} of 12`, { exact: true })).toBeVisible();
}

/** The large file laid over the grid version in the open viewer. */
const largeImage = (page: Page) => viewer(page).locator('img[src*="-large"]');

/** The whole element is inside the viewport. */
async function expectOnScreen(page: Page, locator: Locator, what: string) {
	const box = await locator.boundingBox();
	const viewport = page.viewportSize();
	expect(box, what).not.toBeNull();
	expect(box!.x, `${what} left`).toBeGreaterThanOrEqual(-0.5);
	expect(box!.y, `${what} top`).toBeGreaterThanOrEqual(-0.5);
	expect(box!.x + box!.width, `${what} right`).toBeLessThanOrEqual(viewport!.width + 0.5);
	expect(box!.y + box!.height, `${what} bottom`).toBeLessThanOrEqual(viewport!.height + 0.5);
}

test.describe("gallery, signed out", () => {
	test("no axe violations with the lightbox open, before and after a move", async ({ page }) => {
		await page.goto("/gallery");
		await openPhoto(page, 3);
		await expectNoViolations(page);
		await viewer(page).getByRole("button", { name: "Next" }).click();
		await expectNoViolations(page);
	});

	test("names each photo's button with what it opens, by its alt text", async ({ page }) => {
		await page.goto("/gallery");
		await expect(photoButtons(page).first()).toHaveAccessibleName(
			"View larger: Soft light across a pale floor, a row of rolled mats. Empty, quiet.",
		);
		await expect(photoButtons(page).nth(2)).toHaveAccessibleName(
			"View larger: A long-haired dachshund lying full length on a sage mat, seen from the side.",
		);
	});

	test("shows two photos across on a phone and more on desktop", async ({ page }, testInfo) => {
		await page.goto("/gallery");
		await expect(photoButtons(page)).toHaveCount(12);
		const lefts = await photoButtons(page).evaluateAll((buttons) => buttons.map((b) => Math.round(b.getBoundingClientRect().x)));
		expect(new Set(lefts).size).toBe(isPhone(testInfo) ? 2 : 4);
	});

	test("asks for no large file until a photo is opened, then only the one shown", async ({ page }) => {
		const large: string[] = [];
		page.on("request", (request) => {
			const url = decodeURIComponent(request.url());
			if (url.includes("-large")) large.push(new URL(url).pathname);
		});
		await page.goto("/gallery");
		// Scroll through the whole grid, so the lazy photos load too.
		await photoButtons(page).last().scrollIntoViewIfNeeded();
		await page.waitForLoadState("networkidle");
		expect(large).toEqual([]);
		await openPhoto(page, 3);
		await expect(largeImage(page)).toHaveCSS("opacity", "1");
		expect(large).toEqual(["/images/gallery/dachshund-mat-large.webp"]);
		await viewer(page).getByRole("button", { name: "Next" }).click();
		await expect(largeImage(page)).toHaveCSS("opacity", "1");
		expect(large).toEqual(["/images/gallery/dachshund-mat-large.webp", "/images/gallery/paws-large.webp"]);
	});

	test("keeps the grid version, with no message, when the large file fails", async ({ page }) => {
		await page.route(/-large/, (route) => route.abort());
		await page.goto("/gallery");
		const failed = page.waitForEvent("requestfailed", (request) => request.url().includes("-large"));
		await openPhoto(page, 1);
		await failed;
		await expect(largeImage(page)).toHaveCSS("opacity", "0");
		const shown = viewer(page).getByRole("img");
		await expect(shown).toHaveCount(1);
		await expect.poll(() => shown.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(600);
		await expect(viewer(page).getByRole("alert")).toHaveCount(0);
		await expect(viewer(page).getByRole("status")).toHaveCount(0);
	});

	test("shows the large file again for a photo seen before", async ({ page }) => {
		await page.goto("/gallery");
		await openPhoto(page, 1);
		await expect(largeImage(page)).toHaveCSS("opacity", "1");
		await viewer(page).getByRole("button", { name: "Next" }).click();
		await viewer(page).getByRole("button", { name: "Previous" }).click();
		await expect(largeImage(page)).toHaveCSS("opacity", "1");
		await page.keyboard.press("Escape");
		await openPhoto(page, 1);
		await expect(largeImage(page)).toHaveCSS("opacity", "1");
	});

	for (const key of ["Enter", "Space"]) {
		test(`opens with ${key}, keeps focus inside, and Escape returns focus to the photo`, async ({ page }) => {
			await page.goto("/gallery");
			const opener = photoButtons(page).nth(4);
			await opener.focus();
			await page.keyboard.press(key);
			await expect(viewer(page)).toBeVisible();
			await expect(viewer(page).getByRole("button", { name: "Close" })).toBeFocused();
			for (const tab of ["Tab", "Tab", "Tab", "Tab", "Tab", "Tab", "Shift+Tab", "Shift+Tab", "Shift+Tab", "Shift+Tab"]) {
				await page.keyboard.press(tab);
				// Never a control of the page behind. (The browser may pass through its own toolbar, which leaves the body.)
				const outside = await page.evaluate(
					() => document.activeElement !== document.body && !document.activeElement?.closest("dialog[open]"),
				);
				expect(outside, `focus left the dialog on ${tab}`).toBe(false);
			}
			await page.keyboard.press("ArrowRight");
			await expect(viewer(page).getByText("6 of 12", { exact: true })).toBeVisible();
			await page.keyboard.press("Escape");
			await expect(viewer(page)).toBeHidden();
			await expect(opener).toBeFocused();
		});
	}

	test("opens a second time after Escape, and arrow keys still work after a click on the photo", async ({ page }) => {
		await page.goto("/gallery");
		await openPhoto(page, 2);
		await page.keyboard.press("Escape");
		await expect(viewer(page)).toBeHidden();
		await openPhoto(page, 2);
		await largeImage(page).click();
		await expect(viewer(page)).toBeVisible();
		await page.keyboard.press("ArrowLeft");
		await expect(viewer(page).getByText("1 of 12", { exact: true })).toBeVisible();
	});

	test("closes on the backdrop and by Close, not on the photo or caption", async ({ page }) => {
		await page.goto("/gallery");
		await openPhoto(page, 6);
		await largeImage(page).click();
		await viewer(page).getByText("The entrance. Shoes off. Paws as they are.", { exact: true }).click();
		await viewer(page).getByText("6 of 12", { exact: true }).click();
		await expect(viewer(page)).toBeVisible();
		// The margin around the panel is the backdrop.
		await page.mouse.click(4, 4);
		await expect(viewer(page)).toBeHidden();
		await expect(photoButtons(page).nth(5)).toBeFocused();
		await openPhoto(page, 6);
		await viewer(page).getByRole("button", { name: "Close" }).click();
		await expect(viewer(page)).toBeHidden();
		await expect(photoButtons(page).nth(5)).toBeFocused();
	});

	test("stays open after a double-click on a photo where the backdrop will be", async ({ page }) => {
		// Wide enough for the grid's outer edge to lie outside the viewer's panel.
		await page.setViewportSize({ width: 1280, height: 800 });
		await page.goto("/gallery");
		const box = (await photoButtons(page).first().boundingBox())!;
		const point = { x: box.x + 4, y: box.y + box.height / 2 };
		await page.mouse.dblclick(point.x, point.y);
		await expect(viewer(page)).toBeVisible();
		await expect(viewer(page).getByText("1 of 12", { exact: true })).toBeVisible();
		// Without this the second click would have missed the backdrop, and the test would prove nothing.
		expect(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.tagName, point)).toBe("DIALOG");
		// One click there, on its own, still closes it.
		await page.mouse.click(point.x, point.y);
		await expect(viewer(page)).toBeHidden();
	});

	test("holds the page still while open and leaves it where it was", async ({ page }) => {
		await page.goto("/gallery");
		const scrollY = () => page.evaluate(() => Math.round(window.scrollY));
		await photoButtons(page).nth(8).scrollIntoViewIfNeeded();
		const before = await scrollY();
		expect(before).toBeGreaterThan(0);
		await openPhoto(page, 9);
		await page.mouse.move(4, 100);
		await page.mouse.wheel(0, 600);
		await page.keyboard.press("PageDown");
		// Scrolling is applied on a later frame, so give it the chance to happen before saying it didn't.
		await page.waitForTimeout(300);
		expect(await scrollY()).toBe(before);
		await page.keyboard.press("Escape");
		await expect(viewer(page)).toBeHidden();
		expect(await scrollY()).toBe(before);
		// And scrolls again afterwards.
		await page.mouse.wheel(0, -600);
		await expect.poll(scrollY).toBeLessThan(before);
	});

	// Headless Chromium hides scrollbars by default, so this needs a browser of its own to have one that takes up room.
	test("does not shift sideways when the scrollbar goes", async ({ playwright, baseURL }) => {
		const browser = await playwright.chromium.launch({ ignoreDefaultArgs: ["--hide-scrollbars"] });
		try {
			// A desktop window in every project: phones have no scrollbar that takes up room.
			const page = await browser.newPage({
				baseURL,
				viewport: { width: 1280, height: 800 },
				isMobile: false,
				hasTouch: false,
				deviceScaleFactor: 1,
			});
			await page.goto("/gallery");
			expect(await page.evaluate(() => window.innerWidth - document.documentElement.clientWidth)).toBeGreaterThan(0);
			const headingX = () => page.evaluate(() => document.querySelector("h1")!.getBoundingClientRect().x);
			const before = await headingX();
			await openPhoto(page, 1);
			expect(await headingX()).toBe(before);
		} finally {
			await browser.close();
		}
	});

	test("leaves the page on Back, with no address of its own for a photo", async ({ page }) => {
		await page.goto("/faq");
		await page.goto("/gallery");
		await openPhoto(page, 1);
		await viewer(page).getByRole("button", { name: "Next" }).click();
		await expect(page).toHaveURL(/\/gallery$/);
		await page.keyboard.press("Escape");
		await page.goBack();
		await expect(page).toHaveURL(/\/faq$/);
	});

	test("runs no opening animation under reduced motion", async ({ page }) => {
		// The config already asks for reduced motion.
		await page.goto("/gallery");
		await openPhoto(page, 1);
		const seconds = await viewer(page).evaluate((dialog) => parseFloat(getComputedStyle(dialog).animationDuration));
		expect(seconds).toBeLessThanOrEqual(0.001);
	});

	for (const [width, height] of [
		[375, 812],
		[667, 375],
	]) {
		test(`fits every photo, caption and button at ${width}x${height}`, async ({ page }) => {
			// A phone's sizes, set here so that they hold in every project.
			await page.setViewportSize({ width, height });
			await page.goto("/gallery");
			await openPhoto(page, 1);
			const dialog = viewer(page);
			for (let n = 1; n <= 12; n++) {
				await expect(dialog.getByText(`${n} of 12`, { exact: true })).toBeVisible();
				const photo = dialog.getByRole("img");
				const caption = dialog.locator("p").nth(1);
				await expectOnScreen(page, photo, `photo ${n}`);
				await expectOnScreen(page, caption, `caption ${n}`);
				const box = (await photo.boundingBox())!;
				// Large enough to be worth opening: at least the height the grid gives it on a small phone.
				expect(box.height, `photo ${n} height`).toBeGreaterThanOrEqual(200);
				await expect(photo).toHaveCSS("object-fit", "contain");
				for (const name of ["Previous", "Next", "Close"]) {
					const button = dialog.getByRole("button", { name });
					await expectOnScreen(page, button, `${name} on ${n}`);
					const size = (await button.boundingBox())!;
					expect(size.width, `${name} width`).toBeGreaterThanOrEqual(44);
					expect(size.height, `${name} height`).toBeGreaterThanOrEqual(44);
				}
				// Nothing is hidden below the fold of the panel.
				const overflow = await dialog.evaluate((d) => d.firstElementChild!.scrollHeight - d.firstElementChild!.clientHeight);
				expect(overflow, `panel overflow on ${n}`).toBeLessThanOrEqual(1);
				await page.keyboard.press("ArrowRight");
			}
		});
	}
});

test.describe("gallery photo hover", () => {
	// Hover needs a pointer that can hover, which the phone project's touch screen isn't: set here, so it runs in every project.
	test.use({ hasTouch: false, isMobile: false });

	/** How the element looks under the pointer, and how it gets there. */
	async function hovered(page: Page, locator: Locator) {
		await locator.scrollIntoViewIfNeeded();
		await page.mouse.move(0, 0);
		const resting = await locator.evaluate((el) => getComputedStyle(el).boxShadow);
		await locator.hover();
		// The shadow and the lift are eased, so wait for them to arrive.
		await locator.evaluate((el) => Promise.all(el.getAnimations().map((animation) => animation.finished)));
		const style = await locator.evaluate((el) => {
			const { translate, boxShadow, transitionProperty, transitionDuration, transitionTimingFunction } = getComputedStyle(el);
			return { translate, boxShadow, transitionProperty, transitionDuration, transitionTimingFunction };
		});
		return { ...style, resting };
	}

	test("lifts a photo tile as a class card lifts, with the shadow, eased", async ({ page }) => {
		// The config asks for reduced motion, which would hide how the lift is eased.
		await page.emulateMedia({ reducedMotion: "no-preference" });
		await page.goto("/");
		const classCards = page.locator('a[href^="/classes"]').filter({ has: page.locator("h3") });
		const card = await hovered(page, classCards.first());
		await page.goto("/gallery");
		const tile = photoButtons(page).first();
		await expect(tile).toHaveCSS("translate", "none");
		const photo = await hovered(page, tile);
		expect(photo.translate).toBe("0px -2px");
		expect(photo.boxShadow).not.toBe(photo.resting);
		expect(photo.transitionProperty).toContain("translate");
		expect(photo.transitionProperty).toContain("box-shadow");
		expect(parseFloat(photo.transitionDuration)).toBeGreaterThan(0.1);
		const { translate, boxShadow, transitionDuration, transitionTimingFunction } = card;
		expect(photo).toMatchObject({ translate, boxShadow, transitionDuration, transitionTimingFunction });
	});
});

test.describe("gallery without JavaScript", () => {
	test.use({ javaScriptEnabled: false });

	test("still shows the twelve photos in the grid", async ({ page }) => {
		await page.goto("/gallery");
		const images = page.getByRole("list", { name: "Studio photos" }).getByRole("img");
		await expect(images).toHaveCount(12);
		for (let i = 0; i < 12; i++) {
			const image = images.nth(i);
			await image.scrollIntoViewIfNeeded();
			await expect(image).toBeVisible();
			await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(600);
		}
	});
});

test.describe("gallery links", () => {
	test("the signed-out header stays on one line wherever it shows its links", async ({ page }) => {
		// The header's links show from 1024px, so each width is set here.
		for (const width of [1024, 1100, 1280]) {
			await page.setViewportSize({ width, height: 800 });
			await page.goto("/");
			const nav = page.getByRole("navigation", { name: "Main" });
			await expect(nav.getByRole("link", { name: "Gallery" })).toBeVisible();
			const boxes = await nav.getByRole("link").evaluateAll((links) =>
				links.map((link) => {
					// One client rect per line of text.
					const range = document.createRange();
					range.selectNodeContents(link);
					const rect = link.getBoundingClientRect();
					return { top: Math.round(rect.top), right: rect.right, lines: range.getClientRects().length };
				}),
			);
			expect(new Set(boxes.map((b) => b.top)).size, `rows of links at ${width}px`).toBe(1);
			for (const box of boxes) {
				expect(box.lines, `lines in a link at ${width}px`).toBe(1);
				expect(box.right).toBeLessThanOrEqual(width);
			}
			const signIn = page.locator("header").getByRole("link", { name: "Sign in" }).first();
			const signInBox = (await signIn.boundingBox())!;
			const navBox = (await nav.boundingBox())!;
			// Sign in shares the links' row rather than dropping under them.
			expect(signInBox.y).toBeLessThan(navBox.y + navBox.height);
			expect(signInBox.x + signInBox.width).toBeLessThanOrEqual(width);
		}
	});

	test("the home strip's link leads to the gallery", async ({ page }) => {
		await page.goto("/");
		await page.getByRole("link", { name: "See the full gallery" }).click();
		await expect(page).toHaveURL(/\/gallery$/);
		await expect(page.getByRole("heading", { level: 1, name: "The studio, mostly still" })).toBeVisible();
	});

	test("an owner and an admin see the page, with the link in the footer and not the header", async ({ page, context }, testInfo) => {
		await context.setExtraHTTPHeaders({ "X-Real-IP": ipFor(testInfo, "gallery") });
		await createDemo(page);
		for (const role of ["owner", "admin"]) {
			if (role === "admin") {
				await page.goto("/");
				await openDrawer(page);
				await page.getByRole("dialog", { name: "Menu" }).getByRole("button", { name: "Switch to studio admin" }).click();
				await expect(page).toHaveURL(/\/admin$/);
			}
			await page.goto("/gallery");
			await expect(photoButtons(page)).toHaveCount(12);
			await expect(page.locator("header").getByRole("link", { name: "Gallery", includeHidden: true })).toHaveCount(0);
			await expect(page.getByRole("contentinfo").getByRole("link", { name: "Gallery" })).toHaveAttribute("href", "/gallery");
			await openPhoto(page, 1);
			await page.keyboard.press("Escape");
			await expect(viewer(page)).toBeHidden();
		}
	});
});
