import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminClassType } from "@/lib/dal/admin";

const { createClassType, updateClassType } = vi.hoisted(() => ({ createClassType: vi.fn(), updateClassType: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/app/actions/studio/class-types", () => ({ createClassType, updateClassType }));

const { ClassTypeForm } = await import("@/app/admin/classes/_components/ClassTypeForm");
const { AdminNoticeProvider } = await import("@/app/admin/_components/AdminNotice");

const classType = (ownerAttends: boolean) =>
	({
		id: "c1",
		name: "Doga",
		blurb: "Stretch together.",
		whoFor: "",
		ownerNote: "",
		durationMinutes: 60,
		capacity: 6,
		ownerAttends,
	}) as unknown as AdminClassType;

const refusals = [
	["field errors", { ok: false, code: "VALIDATION", message: "Fix the problems with this form.", fields: { name: "Enter a name." } }],
	["a refusal message", { ok: false, code: "INTERNAL", message: "The save failed. Try again." }],
] as const;

const renderForm = (existing?: AdminClassType) =>
	render(
		<AdminNoticeProvider>
			<ClassTypeForm classType={existing} onDone={vi.fn()} />
		</AdminNoticeProvider>,
	);
const ownerAttends = () => screen.getByRole("checkbox", { name: /Owner attends/ });

describe("the class type form after a refused save", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it.each(refusals)("keeps the owner-attends box ticked on an add refused with %s, and sends it again", async (_, refusal) => {
		createClassType.mockResolvedValue(refusal);
		const user = userEvent.setup();
		renderForm();
		await user.click(ownerAttends());
		await user.click(screen.getByRole("button", { name: "Add class type" }));
		await screen.findByRole("alert");

		expect(ownerAttends()).toBeChecked();

		await user.click(screen.getByRole("button", { name: "Add class type" }));
		await waitFor(() => expect(createClassType).toHaveBeenCalledTimes(2));
		expect((createClassType.mock.calls[1][1] as FormData).has("ownerAttends")).toBe(true);
	});

	it.each([
		["ticked", false, true],
		["unticked", true, false],
	])("keeps the box %s when the admin changed it on an edit that is refused", async (_, saved, changedTo) => {
		updateClassType.mockResolvedValue(refusals[1][1]);
		const user = userEvent.setup();
		renderForm(classType(saved));
		await user.click(ownerAttends());
		await user.click(screen.getByRole("button", { name: "Save" }));
		await screen.findByRole("alert");

		expect((ownerAttends() as HTMLInputElement).checked).toBe(changedTo);

		await user.click(screen.getByRole("button", { name: "Save" }));
		await waitFor(() => expect(updateClassType).toHaveBeenCalledTimes(2));
		expect((updateClassType.mock.calls[1][2] as FormData).has("ownerAttends")).toBe(changedTo);
	});
});
