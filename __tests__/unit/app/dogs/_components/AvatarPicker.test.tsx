import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AvatarPicker } from "@/app/dogs/_components/AvatarPicker";

describe("AvatarPicker", () => {
	it("is a fieldset with the legend Avatar and eight radios named Avatar 1 to Avatar 8", () => {
		render(<AvatarPicker value={0} onChange={vi.fn()} />);
		const group = screen.getByRole("group", { name: "Avatar" });
		const radios = within(group).getAllByRole("radio");
		expect(radios.map((r) => r.getAttribute("aria-label"))).toEqual(Array.from({ length: 8 }, (_, i) => `Avatar ${i + 1}`));
		expect(radios.every((r) => r.getAttribute("name") === "avatar")).toBe(true);
	});

	it("submits the zero-based index as each radio's value", () => {
		render(<AvatarPicker value={0} onChange={vi.fn()} />);
		expect(screen.getAllByRole("radio").map((r) => (r as HTMLInputElement).value)).toEqual(["0", "1", "2", "3", "4", "5", "6", "7"]);
	});

	it("checks only the selected one", () => {
		render(<AvatarPicker value={3} onChange={vi.fn()} />);
		expect(screen.getByRole("radio", { name: "Avatar 4" })).toBeChecked();
		expect(screen.getAllByRole("radio").filter((r) => (r as HTMLInputElement).checked)).toHaveLength(1);
	});

	it("tells the parent the index when one is chosen", async () => {
		const onChange = vi.fn();
		render(<AvatarPicker value={0} onChange={onChange} />);
		await userEvent.click(screen.getByRole("radio", { name: "Avatar 6" }));
		expect(onChange).toHaveBeenCalledWith(5);
	});

	it("shows the hint, and the error linked to the group when there is one", () => {
		render(<AvatarPicker value={0} onChange={vi.fn()} error="Pick one of the avatars." />);
		expect(screen.getByText("Pick one. There is no photo upload.")).toBeInTheDocument();
		expect(screen.getByText("Pick one of the avatars.")).toBeInTheDocument();
		expect(screen.getByRole("group", { name: "Avatar" })).toHaveAccessibleDescription(
			"Pick one. There is no photo upload. Pick one of the avatars.",
		);
	});

	it("shows no error text when there is none", () => {
		render(<AvatarPicker value={0} onChange={vi.fn()} />);
		expect(screen.queryByText("Pick one of the avatars.")).not.toBeInTheDocument();
	});
});
