import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { WeekPager } from "@/app/admin/_components/WeekPager";

const base = { start: { year: 2026, month: 12, day: 21 }, label: "21 Dec to 27 Dec" };

describe("WeekPager", () => {
	it("shows both links and the range label", () => {
		render(<WeekPager week={{ ...base, previousHref: "/admin?week=2026-12-14", nextHref: "/admin?week=2026-12-28" }} />);
		expect(screen.getByRole("link", { name: "Previous week" })).toHaveAttribute("href", "/admin?week=2026-12-14");
		expect(screen.getByRole("link", { name: "Next week" })).toHaveAttribute("href", "/admin?week=2026-12-28");
		expect(screen.getByText("21 Dec to 27 Dec")).toBeInTheDocument();
	});
	it("omits Previous at the start", () => {
		render(<WeekPager week={{ ...base, previousHref: null, nextHref: "/admin?week=2026-12-28" }} />);
		expect(screen.queryByRole("link", { name: "Previous week" })).not.toBeInTheDocument();
		expect(screen.getByRole("link", { name: "Next week" })).toBeInTheDocument();
	});
	it("omits Next at the end", () => {
		render(<WeekPager week={{ ...base, previousHref: "/admin?week=2026-12-14", nextHref: null }} />);
		expect(screen.queryByRole("link", { name: "Next week" })).not.toBeInTheDocument();
	});
});
