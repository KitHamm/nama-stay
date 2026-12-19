import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import DogsError from "@/app/dogs/error";

describe("dogs error boundary", () => {
	it("shows the error alert and the way to try again", () => {
		render(<DogsError error={new Error("secret db detail")} retry={vi.fn()} />);
		expect(screen.getByText("We could not load your dogs.")).toBeInTheDocument();
		expect(screen.getByText("Try again in a moment.")).toBeInTheDocument();
		expect(screen.queryByText(/secret db detail/)).not.toBeInTheDocument();
	});

	it("Try again calls retry", async () => {
		const retry = vi.fn();
		render(<DogsError error={new Error("x")} retry={retry} />);
		await userEvent.click(screen.getByRole("button", { name: "Try again" }));
		expect(retry).toHaveBeenCalledTimes(1);
	});
});
