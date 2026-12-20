import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Card } from "@/components/ui/Card";

describe("Card", () => {
	it("renders a div by default", () => {
		render(<Card data-testid="c">x</Card>);
		expect(screen.getByTestId("c").tagName).toBe("DIV");
	});

	it("has the soft shadow by default and drops it when flat", () => {
		render(
			<>
				<Card data-testid="raised">x</Card>
				<Card flat data-testid="flat">
					x
				</Card>
			</>,
		);
		expect(screen.getByTestId("raised")).toHaveClass("shadow-soft");
		expect(screen.getByTestId("flat")).not.toHaveClass("shadow-soft");
		expect(screen.getByTestId("flat")).toHaveClass("border", "rounded-lg");
	});

	it('renders an article with the same surface and passes props through for as="article"', () => {
		render(
			<Card as="article" data-testid="c" id="puppy" aria-label="Puppy" className="extra">
				x
			</Card>,
		);
		const el = screen.getByTestId("c");
		expect(el.tagName).toBe("ARTICLE");
		expect(el).toHaveClass("rounded-lg", "bg-surface-raised", "extra");
		expect(el).toHaveAttribute("id", "puppy");
		expect(screen.getByRole("article", { name: "Puppy" })).toBe(el);
	});
});
