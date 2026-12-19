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

	it("has no Book or Full button", () => {
		render(<SessionCard session={session()} dayLabel="d" spotsLeft={0} />);
		expect(screen.queryByRole("button")).not.toBeInTheDocument();
		expect(screen.queryByRole("link")).not.toBeInTheDocument();
	});
});
