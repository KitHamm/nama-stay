import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SessionCard } from "@/app/timetable/_components/SessionCard";
import type { UpcomingSession } from "@/lib/dal/studio";

function session(overrides: { ownerAttends?: boolean } = {}): UpcomingSession {
	return {
		id: "s1",
		startsAt: new Date("2026-07-18T08:30:00Z"), // 09:30 BST
		endsAt: new Date("2026-07-18T09:10:00Z"), // 10:10 BST
		capacity: 8,
		classType: { slug: "puppy-flow", name: "Puppy Flow", durationMinutes: 40, ownerAttends: overrides.ownerAttends ?? false },
		instructor: { slug: "ada", name: "Ada Paws" },
	};
}

describe("SessionCard", () => {
	it("shows the London time range, class, instructor and spots", () => {
		render(<SessionCard session={session()} dayLabel="Sat 18 Jul" spotsLeft={5} />);
		expect(screen.getByText(/09:30/)).toHaveTextContent("09:30 – 10:10");
		expect(screen.getByRole("heading", { level: 3, name: "Puppy Flow" })).toBeInTheDocument();
		expect(screen.getByText("with Ada Paws")).toBeInTheDocument();
		expect(screen.getByText("5 spots left")).toBeInTheDocument();
	});

	it("is labelled with its class, day and time", () => {
		render(<SessionCard session={session()} dayLabel="Sat 18 Jul" spotsLeft={5} />);
		expect(screen.getByRole("article", { name: "Puppy Flow, Sat 18 Jul at 09:30" })).toBeInTheDocument();
	});

	it.each([
		[3, "3 spots left"],
		[2, "Only 2 left"],
		[1, "Only 1 left"],
		[0, "Full"],
	])("shows %i spots left as %s", (left, label) => {
		render(<SessionCard session={session()} dayLabel="Sat 18 Jul" spotsLeft={left} />);
		expect(screen.getByText(label)).toBeInTheDocument();
	});

	it("shows Owner joins only for owner-attended classes", () => {
		const { unmount } = render(<SessionCard session={session({ ownerAttends: true })} dayLabel="d" spotsLeft={5} />);
		expect(screen.getByText("Owner joins")).toBeInTheDocument();
		unmount();
		render(<SessionCard session={session()} dayLabel="d" spotsLeft={5} />);
		expect(screen.queryByText("Owner joins")).not.toBeInTheDocument();
	});

	it("uses the sunken style only when full", () => {
		const { unmount } = render(<SessionCard session={session()} dayLabel="d" spotsLeft={0} />);
		expect(screen.getByRole("article")).toHaveClass("bg-surface-sunken");
		unmount();
		render(<SessionCard session={session()} dayLabel="d" spotsLeft={4} />);
		expect(screen.getByRole("article")).not.toHaveClass("bg-surface-sunken");
	});

	it("has no Book or Full button without a bookHref", () => {
		render(<SessionCard session={session()} dayLabel="d" spotsLeft={0} />);
		expect(screen.queryByRole("button")).not.toBeInTheDocument();
		expect(screen.queryByRole("link")).not.toBeInTheDocument();
	});

	it("shows a Book link to bookHref with the session as screen-reader context", () => {
		render(<SessionCard session={session()} dayLabel="Sat 18 Jul" spotsLeft={3} bookHref="/book/s1" />);
		const link = screen.getByRole("link", { name: /^Book\s?Puppy Flow, Sat 18 Jul at 09:30$/ });
		expect(link).toHaveAttribute("href", "/book/s1");
		expect(screen.queryByRole("button")).not.toBeInTheDocument();
	});

	it("shows Book, not Full, for the last spot", () => {
		render(<SessionCard session={session()} dayLabel="d" spotsLeft={1} bookHref="/book/s1" />);
		expect(screen.getByRole("link", { name: /^Book/ })).toBeInTheDocument();
	});

	it.each([
		["Join waitlist when full", 0, undefined, "Join waitlist"],
		["On waitlist when full with a dog waiting", 0, "waiting", "On waitlist"],
		["Claim spot when full with a spot held", 0, "held", "Claim spot"],
		["Claim spot with a spot held and others on sale", 2, "held", "Claim spot"],
		["Book with a spot on sale and a dog waiting", 2, "waiting", "Book"],
	] as const)("shows %s, linking to the booking page with the session as context", (_label, spotsLeft, ownerPlace, name) => {
		render(<SessionCard session={session()} dayLabel="Sat 18 Jul" spotsLeft={spotsLeft} bookHref="/book/s1" ownerPlace={ownerPlace} />);
		const link = screen.getByRole("link", { name: new RegExp(`^${name}\\s?Puppy Flow, Sat 18 Jul at 09:30$`) });
		expect(link).toHaveAttribute("href", "/book/s1");
		expect(screen.getAllByRole("link")).toHaveLength(1);
		expect(screen.queryByRole("button")).not.toBeInTheDocument();
	});
});
