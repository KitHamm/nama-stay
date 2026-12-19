import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, type TestInfo } from "@playwright/test";

export const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

/** Fails on any axe violation, listing the rule, impact and offending selectors. */
export async function expectNoViolations(page: Page) {
	const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
	const summary = results.violations.map((v) => ({
		id: v.id,
		impact: v.impact,
		nodes: v.nodes.map((n) => n.target.join(" ")),
	}));
	expect(summary, "axe violations").toEqual([]);
}

export function isPhone(testInfo: TestInfo) {
	return testInfo.project.name === "phone";
}

/** A unique X-Real-IP per test and project, so demo creation (5 per IP per hour) never trips the limit. */
export function ipFor(testInfo: TestInfo, salt: string) {
	let hash = 0;
	for (const ch of `${testInfo.project.name}:${salt}:${testInfo.title}`) hash = (hash * 31 + ch.charCodeAt(0)) % 250;
	return `10.${testInfo.project.name === "phone" ? 1 : 2}.${hash}.${Math.floor(Math.random() * 250) + 1}`;
}

/** Creates a demo from /sign-in and returns on the show-once screen, signed in as the owner. */
export async function createDemo(page: Page) {
	await page.goto("/sign-in");
	await page.getByRole("button", { name: "Create a 24-hour demo account" }).click();
	await expect(page.getByRole("heading", { name: "Save these details now" })).toBeVisible();
}

export async function openDrawer(page: Page) {
	await page.getByRole("button", { name: "Open menu" }).click();
	await expect(page.getByRole("dialog", { name: "Menu" })).toBeVisible();
}
