import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { STUDIO_TEMPLATE } from "@/lib/studio/template";

const { listClassTypes } = vi.hoisted(() => ({ listClassTypes: vi.fn() }));
vi.mock("@/lib/dal/studio", () => ({ listClassTypes }));
vi.mock("next/image", () => ({ default: ({ alt }: { alt: string }) => <span role="img" aria-label={alt} /> }));

const { default: HomePage } = await import("@/app/page");
const { default: ClassesPage } = await import("@/app/classes/page");

listClassTypes.mockResolvedValue(STUDIO_TEMPLATE.classTypes);

describe("Home", () => {
	it("has View timetable as the primary hero and closing buttons, and See the classes as the secondary", async () => {
		render(await HomePage());
		const timetable = screen.getAllByRole("link", { name: "View timetable" });
		expect(timetable).toHaveLength(2);
		for (const link of timetable) expect(link).toHaveAttribute("href", "/timetable");
		expect(screen.getByRole("link", { name: "See the classes" })).toHaveAttribute("href", "/classes");
	});
});

describe("Classes", () => {
	it("gives each class card a See sessions link to its filtered timetable", async () => {
		render(await ClassesPage());
		const links = screen.getAllByRole("link", { name: /^See sessions/ });
		expect(links).toHaveLength(STUDIO_TEMPLATE.classTypes.length);
		STUDIO_TEMPLATE.classTypes.forEach((c, i) => {
			expect(links[i]).toHaveAttribute("href", `/timetable?class=${c.slug}`);
			expect(links[i].textContent).toBe(`See sessions for ${c.name}`);
		});
	});
});
