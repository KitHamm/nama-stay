import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Button } from "@/components/ui/Button";

describe("Button", () => {
	it("runs onClick normally", () => {
		const onClick = vi.fn();
		render(<Button onClick={onClick}>Go</Button>);
		fireEvent.click(screen.getByRole("button"));
		expect(onClick).toHaveBeenCalledTimes(1);
	});

	it("ignores clicks while aria-disabled, without a click handler running", () => {
		const onClick = vi.fn();
		render(
			<Button aria-disabled="true" onClick={onClick}>
				Full
			</Button>,
		);
		fireEvent.click(screen.getByRole("button"));
		expect(onClick).not.toHaveBeenCalled();
	});

	it("does not submit a form while aria-disabled", () => {
		const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault());
		render(
			<form onSubmit={onSubmit}>
				<Button type="submit" aria-disabled>
					Book
				</Button>
			</form>,
		);
		fireEvent.click(screen.getByRole("button"));
		expect(onSubmit).not.toHaveBeenCalled();
	});

	it("submits a form when not aria-disabled", () => {
		const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault());
		render(
			<form onSubmit={onSubmit}>
				<Button type="submit">Book</Button>
			</form>,
		);
		fireEvent.click(screen.getByRole("button"));
		expect(onSubmit).toHaveBeenCalledTimes(1);
	});
});
