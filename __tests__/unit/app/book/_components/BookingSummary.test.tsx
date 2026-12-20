import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BookingSummary } from "@/app/book/_components/BookingSummary";
import type { BookingSession } from "@/lib/dal/bookings";

const session = (over: Partial<BookingSession> = {}, ownerAttends = false): BookingSession => ({
	id: "s1",
	startsAt: new Date("2026-12-20T10:00:00Z"),
	endsAt: new Date("2026-12-20T11:00:00Z"),
	capacity: 6,
	spotsLeft: 2,
	classTypeId: "c1",
	classType: { slug: "doga", name: "Doga", ownerAttends },
	instructor: { name: "Ines Okafor-Reid" },
	...over,
});

describe("BookingSummary", () => {
	it("shows the class, when, with and capacity", () => {
		render(<BookingSummary session={session()} />);
		expect(screen.getByText("Class")).toBeInTheDocument();
		expect(screen.getByRole("heading", { level: 2, name: "Doga" })).toBeInTheDocument();
		expect(screen.getByText("Sunday 20 December, 10:00 to 11:00")).toBeInTheDocument();
		expect(screen.getByText("Ines Okafor-Reid")).toBeInTheDocument();
		expect(screen.getByText("6 dogs, 2 spots left")).toBeInTheDocument();
		expect(screen.getByText("Only 2 left")).toBeInTheDocument();
		expect(screen.queryByText("Owner joins")).not.toBeInTheDocument();
	});

	it("says pairs and Owner joins for Doga", () => {
		render(<BookingSummary session={session({}, true)} />);
		expect(screen.getByText("6 pairs, 2 spots left")).toBeInTheDocument();
		expect(screen.getByText("Owner joins")).toBeInTheDocument();
	});

	it("shows Full with no spots", () => {
		render(<BookingSummary session={session({ spotsLeft: 0 })} />);
		expect(screen.getByText("Full")).toBeInTheDocument();
	});
});
