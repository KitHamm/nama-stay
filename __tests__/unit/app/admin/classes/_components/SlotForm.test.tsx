import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminSlot } from "@/lib/dal/admin";

const { createSlot, updateSlot, removeSlot } = vi.hoisted(() => ({ createSlot: vi.fn(), updateSlot: vi.fn(), removeSlot: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/app/actions/studio/slots", () => ({ createSlot, updateSlot, removeSlot }));

const { SlotForm } = await import("@/app/admin/classes/_components/SlotForm");
const { AdminNoticeProvider } = await import("@/app/admin/_components/AdminNotice");

const classTypes = [
	{ id: "c1", name: "Puppy Flow" },
	{ id: "c2", name: "Doga" },
];
const instructors = [
	{ id: "i1", name: "Ada Paws" },
	{ id: "i2", name: "Ravi Menon" },
];
const slot = {
	id: "w1",
	weekday: "FRIDAY",
	startTime: "14:00",
	classType: { id: "c2", name: "Doga" },
	instructor: { id: "i2", name: "Ravi Menon" },
} as unknown as AdminSlot;

const refusals = [
	["field errors", { ok: false, code: "VALIDATION", message: "Fix the problems with this form.", fields: { startTime: "Pick a time." } }],
	["a refusal message", { ok: false, code: "CONFLICT", message: "That instructor is already teaching then." }],
] as const;

const renderForm = (existing?: AdminSlot) =>
	render(
		<AdminNoticeProvider>
			<SlotForm slot={existing} classTypes={classTypes} instructors={instructors} onDone={vi.fn()} />
		</AdminNoticeProvider>,
	);

describe("the weekly slot form after a refused save", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it.each(refusals)("keeps the Day, Class and Instructor picked on an add refused with %s, and sends them again", async (_, refusal) => {
		createSlot.mockResolvedValue(refusal);
		const user = userEvent.setup();
		renderForm();
		await user.selectOptions(screen.getByLabelText(/^Day/), "THURSDAY");
		await user.selectOptions(screen.getByLabelText(/^Class/), "c2");
		await user.selectOptions(screen.getByLabelText(/^Instructor/), "i2");
		await user.click(screen.getByRole("button", { name: "Add to schedule" }));
		await screen.findByRole("alert");

		expect(screen.getByLabelText(/^Day/)).toHaveValue("THURSDAY");
		expect(screen.getByLabelText(/^Class/)).toHaveValue("c2");
		expect(screen.getByLabelText(/^Instructor/)).toHaveValue("i2");

		await user.click(screen.getByRole("button", { name: "Add to schedule" }));
		await waitFor(() => expect(createSlot).toHaveBeenCalledTimes(2));
		expect(Object.fromEntries(createSlot.mock.calls[1][1] as FormData)).toMatchObject({
			weekday: "THURSDAY",
			classTypeId: "c2",
			instructorId: "i2",
		});
	});

	it("keeps the slot's own Day, Class and Instructor on a refused edit, so saving again doesn't move it", async () => {
		updateSlot.mockResolvedValue(refusals[1][1]);
		const user = userEvent.setup();
		renderForm(slot);
		await user.click(screen.getByRole("button", { name: "Save" }));
		await screen.findByRole("alert");

		expect(screen.getByLabelText(/^Day/)).toHaveValue("FRIDAY");
		expect(screen.getByLabelText(/^Class/)).toHaveValue("c2");
		expect(screen.getByLabelText(/^Instructor/)).toHaveValue("i2");

		await user.click(screen.getByRole("button", { name: "Save" }));
		await waitFor(() => expect(updateSlot).toHaveBeenCalledTimes(2));
		expect(Object.fromEntries(updateSlot.mock.calls[1][2] as FormData)).toMatchObject({
			weekday: "FRIDAY",
			classTypeId: "c2",
			instructorId: "i2",
		});
	});
});
