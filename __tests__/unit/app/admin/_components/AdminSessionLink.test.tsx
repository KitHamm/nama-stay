import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AdminSessionLink } from "@/app/admin/_components/AdminSessionLink";

const session = {
	id: "s1",
	startsAt: new Date("2026-12-25T18:00:00Z"),
	endsAt: new Date("2026-12-25T18:45:00Z"),
	capacity: 8,
	className: "Doga",
	bookedDogs: 5,
};

describe("AdminSessionLink", () => {
	it("links to the session page with time, class and n/cap booked", () => {
		render(<AdminSessionLink session={session} past={false} />);
		const link = screen.getByRole("link");
		expect(link).toHaveAttribute("href", "/admin/sessions/s1");
		expect(link).toHaveTextContent("18:00");
		expect(link).toHaveTextContent("Doga");
		expect(link).toHaveTextContent("5/8 booked");
		expect(screen.queryByText("Past")).not.toBeInTheDocument();
		expect(screen.queryByText("Full")).not.toBeInTheDocument();
	});
	it("marks a past session", () => {
		render(<AdminSessionLink session={session} past />);
		expect(screen.getByText("Past")).toBeInTheDocument();
	});
	it("shows a full session as n/n", () => {
		render(<AdminSessionLink session={{ ...session, bookedDogs: 8 }} past={false} />);
		expect(screen.getByRole("link")).toHaveTextContent("8/8 booked");
		expect(screen.getByText("Full")).toBeInTheDocument();
	});
});
