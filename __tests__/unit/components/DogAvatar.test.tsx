import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DogAvatar } from "@/components/DogAvatar";

describe("DogAvatar", () => {
	it("is hidden from assistive tech when it has no label", () => {
		const { container } = render(<DogAvatar avatar={0} size="lg" />);
		const svg = container.querySelector("svg");
		expect(svg).toHaveAttribute("aria-hidden", "true");
		expect(svg).not.toHaveAttribute("role");
	});

	it("is an image with its label when given one", () => {
		const { getByRole } = render(<DogAvatar avatar={2} size="md" label="Biscuit" />);
		expect(getByRole("img", { name: "Biscuit" })).toBeInTheDocument();
	});

	it.each([0, 1, 2, 3, 4, 5, 6, 7])("draws avatar %i", (avatar) => {
		const { container } = render(<DogAvatar avatar={avatar} size="sm" />);
		expect(container.querySelector("svg")).toBeInTheDocument();
	});

	it("draws something for an out-of-range index rather than crashing", () => {
		const { container } = render(<DogAvatar avatar={99} size="sm" />);
		expect(container.querySelector("svg rect")).toBeInTheDocument();
	});

	it("draws the avatars differently from each other", () => {
		const markup = [0, 1, 2, 3, 4, 5, 6, 7].map((avatar) => render(<DogAvatar avatar={avatar} size="sm" />).container.innerHTML);
		expect(new Set(markup).size).toBe(8);
	});
});
