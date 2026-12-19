import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DogCard } from "@/app/dogs/_components/DogCard";

const dog = { id: "d1", name: "Biscuit", breed: "Beagle", ageYears: 6, notes: "Prefers the corner mat.", avatar: 0 };

describe("DogCard", () => {
	it("shows the name, breed and age, the notes and an Edit link to the edit page", () => {
		render(<DogCard dog={dog} />);
		expect(screen.getByRole("heading", { name: "Biscuit" })).toBeInTheDocument();
		expect(screen.getByText("Beagle, 6 years")).toBeInTheDocument();
		expect(screen.getByText("Prefers the corner mat.")).toBeInTheDocument();
		// The dog's name is in a screen-reader-only span after "Edit".
		const edit = screen.getByRole("link", { name: /^Edit\s*Biscuit$/ });
		expect(edit).toHaveAttribute("href", "/dogs/d1/edit");
		expect(edit).toHaveTextContent("Edit");
	});

	it("says under 1 year for age 0 and 1 year for age 1", () => {
		const { rerender } = render(<DogCard dog={{ ...dog, ageYears: 0 }} />);
		expect(screen.getByText("Beagle, under 1 year")).toBeInTheDocument();
		rerender(<DogCard dog={{ ...dog, ageYears: 1 }} />);
		expect(screen.getByText("Beagle, 1 year")).toBeInTheDocument();
	});

	it("says No notes. when there are none", () => {
		render(<DogCard dog={{ ...dog, notes: null }} />);
		expect(screen.getByText("No notes.")).toBeInTheDocument();
	});

	it("shows notes as plain text, not markup", () => {
		render(<DogCard dog={{ ...dog, notes: "<script>alert(1)</script><b>hi</b>" }} />);
		expect(screen.getByText("<script>alert(1)</script><b>hi</b>")).toBeInTheDocument();
		expect(document.querySelector("article b")).toBeNull();
	});

	it("is an article labelled by the dog's name, with a decorative avatar", () => {
		const { container } = render(<DogCard dog={dog} />);
		expect(screen.getByRole("article", { name: "Biscuit" })).toBeInTheDocument();
		expect(container.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
	});
});
