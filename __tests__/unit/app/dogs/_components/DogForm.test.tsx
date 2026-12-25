import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DogFormResponse } from "@/lib/dogs/dog-form";

const { replace } = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));

const { DogForm } = await import("@/app/dogs/_components/DogForm");

const empty = { name: "", breed: "", ageYears: "", notes: "", avatar: 0 };
const filled = { name: "Biscuit", breed: "Beagle", ageYears: "6", notes: "Corner mat.", avatar: 3 };

function renderAdd(saveAction = vi.fn<(p: DogFormResponse | undefined, f: FormData) => Promise<DogFormResponse>>()) {
	render(<DogForm initial={empty} saveAction={saveAction} submitLabel="Add dog" pendingLabel="Adding dog…" />);
	return saveAction;
}

function renderEdit(
	saveAction = vi.fn<(p: DogFormResponse | undefined, f: FormData) => Promise<DogFormResponse>>(),
	removeAction = vi.fn(),
) {
	// jsdom has no modal dialog support.
	HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
		this.setAttribute("open", "");
	};
	HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
		this.removeAttribute("open");
		this.dispatchEvent(new Event("close"));
	};
	render(
		<DogForm
			initial={filled}
			saveAction={saveAction}
			submitLabel="Save changes"
			pendingLabel="Saving…"
			remove={{ dogName: "Biscuit", action: removeAction }}
		/>,
	);
	return { saveAction, removeAction };
}

const fieldError = (fields: Record<string, string>): DogFormResponse =>
	({ ok: false, message: "Fix the problems with this form.", code: "VALIDATION", fields }) as unknown as DogFormResponse;
const failure = (message: string, code: string): DogFormResponse => ({ ok: false, message, code }) as unknown as DogFormResponse;

describe("DogForm", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it("add: starts empty with Avatar 1 checked and the field hints", () => {
		renderAdd();
		expect(screen.getByLabelText(/^Name/)).toHaveValue("");
		expect(screen.getByRole("radio", { name: "Avatar 1" })).toBeChecked();
		expect(screen.getByText("A cross or 'not sure' is fine.")).toBeInTheDocument();
		expect(screen.getByText("Enter 0 for under one year.")).toBeInTheDocument();
		expect(screen.getByText("Anything the instructor should know: nerves, joints, favourite corner.")).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Add dog" })).toBeInTheDocument();
		expect(screen.getByRole("link", { name: "Cancel" })).toHaveAttribute("href", "/dogs");
		expect(screen.queryByRole("button", { name: "Remove dog" })).not.toBeInTheDocument();
	});

	it("edit: is filled in, with Save changes, Cancel and Remove dog", () => {
		renderEdit();
		expect(screen.getByLabelText(/^Name/)).toHaveValue("Biscuit");
		expect(screen.getByLabelText(/^Breed/)).toHaveValue("Beagle");
		expect(screen.getByLabelText(/^Age in years/)).toHaveValue("6");
		expect(screen.getByLabelText(/^Notes/)).toHaveValue("Corner mat.");
		expect(screen.getByRole("radio", { name: "Avatar 4" })).toBeChecked();
		expect(screen.getByRole("button", { name: "Save changes" })).toBeInTheDocument();
		expect(screen.getByRole("link", { name: "Cancel" })).toHaveAttribute("href", "/dogs");
		expect(screen.getByRole("button", { name: "Remove dog" })).toBeInTheDocument();
	});

	it("submits what was typed and the chosen avatar to the save action", async () => {
		const save = renderAdd(vi.fn().mockResolvedValue(failure("x", "SERVER")));
		await userEvent.type(screen.getByLabelText(/^Name/), "Rex");
		await userEvent.type(screen.getByLabelText(/^Breed/), "Lab");
		await userEvent.type(screen.getByLabelText(/^Age in years/), "2");
		await userEvent.click(screen.getByRole("radio", { name: "Avatar 5" }));
		await userEvent.click(screen.getByRole("button", { name: "Add dog" }));
		await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
		const formData = save.mock.calls[0][1];
		expect(Object.fromEntries(formData.entries())).toEqual({ name: "Rex", breed: "Lab", ageYears: "2", notes: "", avatar: "4" });
	});

	it("shows the error summary, focused, linking to each field, with aria-invalid and the typed values kept", async () => {
		const save = vi
			.fn()
			.mockResolvedValue(fieldError({ name: "Use 30 characters or fewer.", ageYears: "Enter a whole number from 0 to 30." }));
		renderAdd(save);
		await userEvent.type(screen.getByLabelText(/^Name/), "Rex");
		await userEvent.type(screen.getByLabelText(/^Age in years/), "two");
		await userEvent.click(screen.getByRole("button", { name: "Add dog" }));
		const summary = await screen.findByText("There are 2 problems with this form.");
		await waitFor(() => expect(summary.closest("[tabindex='-1']")).toHaveFocus());
		expect(screen.getByRole("link", { name: "Use 30 characters or fewer." })).toHaveAttribute("href", "#dog-name");
		expect(screen.getByRole("link", { name: "Enter a whole number from 0 to 30." })).toHaveAttribute("href", "#dog-age");
		expect(screen.getByLabelText(/^Name/)).toHaveAttribute("aria-invalid", "true");
		expect(screen.getByLabelText(/^Age in years/)).toHaveAttribute("aria-invalid", "true");
		expect(screen.getByLabelText(/^Breed/)).not.toHaveAttribute("aria-invalid", "true");
		expect(screen.getByLabelText(/^Name/)).toHaveValue("Rex");
		expect(screen.getByLabelText(/^Age in years/)).toHaveValue("two");
	});

	it("a summary link focuses its field", async () => {
		renderAdd(vi.fn().mockResolvedValue(fieldError({ breed: "Enter a breed. 'Not sure' is fine." })));
		await userEvent.click(screen.getByRole("button", { name: "Add dog" }));
		await userEvent.click(await screen.findByRole("link", { name: "Enter a breed. 'Not sure' is fine." }));
		expect(screen.getByLabelText(/^Breed/)).toHaveFocus();
	});

	it("shows an avatar error in the summary linking to the first avatar", async () => {
		renderAdd(vi.fn().mockResolvedValue(fieldError({ avatar: "Pick one of the avatars." })));
		await userEvent.click(screen.getByRole("button", { name: "Add dog" }));
		expect(await screen.findByRole("link", { name: "Pick one of the avatars." })).toHaveAttribute("href", "#dog-avatar-0");
	});

	it("'no longer on your account' shows the alert with a link to My dogs and keeps typed values", async () => {
		const { saveAction } = renderEdit(vi.fn().mockResolvedValue(failure("This dog is no longer on your account.", "NOT_FOUND")));
		await userEvent.clear(screen.getByLabelText(/^Name/));
		await userEvent.type(screen.getByLabelText(/^Name/), "Biscuit II");
		await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
		expect(await screen.findByText("This dog is no longer on your account.")).toBeInTheDocument();
		expect(saveAction).toHaveBeenCalled();
		expect(screen.getByRole("link", { name: "Go to My dogs" })).toHaveAttribute("href", "/dogs");
		expect(screen.getByLabelText(/^Name/)).toHaveValue("Biscuit II");
	});

	it("an expired demo shows the expired message with a link to sign in and keeps typed values", async () => {
		renderAdd(vi.fn().mockResolvedValue(failure("Your demo account has expired. Create a new one.", "EXPIRED")));
		await userEvent.type(screen.getByLabelText(/^Name/), "Rex");
		await userEvent.click(screen.getByRole("button", { name: "Add dog" }));
		expect(await screen.findByText("Your demo account has expired. Create a new one.")).toBeInTheDocument();
		expect(screen.getByRole("link", { name: "Create a new demo account" })).toHaveAttribute("href", "/sign-in");
		expect(screen.getByLabelText(/^Name/)).toHaveValue("Rex");
	});

	it("any other failure shows its message without extra links and keeps typed values", async () => {
		renderAdd(vi.fn().mockResolvedValue(failure("We could not save your dog. Try again in a moment.", "SERVER")));
		await userEvent.type(screen.getByLabelText(/^Name/), "Rex");
		await userEvent.click(screen.getByRole("button", { name: "Add dog" }));
		expect(await screen.findByText("We could not save your dog. Try again in a moment.")).toBeInTheDocument();
		expect(screen.queryByRole("link", { name: "Go to My dogs" })).not.toBeInTheDocument();
		expect(screen.queryByRole("link", { name: "Create a new demo account" })).not.toBeInTheDocument();
		expect(screen.getByLabelText(/^Name/)).toHaveValue("Rex");
	});

	it.each([
		["field errors", fieldError({ name: "Use 30 characters or fewer." })],
		["a failure message", failure("We could not save your dog. Try again in a moment.", "SERVER")],
	])("keeps the chosen avatar after a save refused with %s, and sends it again", async (_, refusal) => {
		const save = vi.fn().mockResolvedValue(refusal);
		renderEdit(save);
		await userEvent.click(screen.getByRole("radio", { name: "Avatar 6" }));
		await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
		await screen.findByRole("alert");

		expect(screen.getByRole("radio", { name: "Avatar 6" })).toBeChecked();
		expect(screen.getByRole("radio", { name: "Avatar 4" })).not.toBeChecked();

		await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
		await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
		expect((save.mock.calls[1][1] as FormData).get("avatar")).toBe("5");
	});

	// An early save reaches the action with values React never saw typed: set the DOM without firing change events.
	it("keeps and sends the submitted fields when React never saw them typed, and the save is refused", async () => {
		const save = renderAdd(vi.fn().mockResolvedValue(fieldError({ ageYears: "Enter a whole number from 0 to 30." })));
		const name = screen.getByLabelText<HTMLInputElement>(/^Name/);
		const breed = screen.getByLabelText<HTMLInputElement>(/^Breed/);
		const age = screen.getByLabelText<HTMLInputElement>(/^Age in years/);
		const notes = screen.getByLabelText<HTMLTextAreaElement>(/^Notes/);
		name.value = " Rex ";
		breed.value = "Lab";
		age.value = "two";
		notes.value = "Shy of hats.";
		screen.getByRole<HTMLInputElement>("radio", { name: "Avatar 6" }).checked = true;

		await userEvent.click(screen.getByRole("button", { name: "Add dog" }));
		await screen.findByRole("alert");

		expect(Object.fromEntries(save.mock.calls[0][1].entries())).toEqual({
			name: " Rex ",
			breed: "Lab",
			ageYears: "two",
			notes: "Shy of hats.",
			avatar: "5",
		});
		expect(name).toHaveValue(" Rex ");
		expect(breed).toHaveValue("Lab");
		expect(age).toHaveValue("two");
		expect(notes).toHaveValue("Shy of hats.");
		expect(screen.getByRole("radio", { name: "Avatar 6" })).toBeChecked();
	});

	it("after a refused removal, a save shows the save button as busy, not Remove", async () => {
		let finish: (value: DogFormResponse) => void = () => undefined;
		const save = vi.fn().mockReturnValue(new Promise<DogFormResponse>((resolve) => (finish = resolve)));
		const removeAction = vi.fn().mockResolvedValue(failure("We could not remove your dog.", "SERVER"));
		renderEdit(save, removeAction);
		await userEvent.click(screen.getByRole("button", { name: "Remove dog" }));
		await userEvent.click(screen.getByRole("dialog").querySelectorAll("button")[1]);
		await screen.findByText("We could not remove your dog.");

		await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
		expect(await screen.findByRole("button", { name: "Saving…" })).toHaveAttribute("aria-busy", "true");
		expect(screen.queryByRole("button", { name: "Removing…" })).not.toBeInTheDocument();
		finish(failure("x", "SERVER"));
		expect(await screen.findByRole("button", { name: "Save changes" })).not.toBeDisabled();
	});

	it("shows the busy label and aria-busy while saving, and disables the button", async () => {
		let finish: (value: DogFormResponse) => void = () => undefined;
		const save = vi.fn().mockReturnValue(new Promise<DogFormResponse>((resolve) => (finish = resolve)));
		renderAdd(save);
		await userEvent.click(screen.getByRole("button", { name: "Add dog" }));
		const busy = await screen.findByRole("button", { name: "Adding dog…" });
		expect(busy).toHaveAttribute("aria-busy", "true");
		expect(busy).toBeDisabled();
		finish(failure("x", "SERVER"));
		expect(await screen.findByRole("button", { name: "Add dog" })).not.toBeDisabled();
	});

	it("the remove dialog says Remove Biscuit? with the booking text, and Keep dog doesn't remove", async () => {
		const { removeAction } = renderEdit();
		await userEvent.click(screen.getByRole("button", { name: "Remove dog" }));
		const dialog = screen.getByRole("dialog", { name: "Remove Biscuit?" });
		expect(dialog).toHaveTextContent(
			"Upcoming bookings and waitlist places for this dog will be cancelled. Past bookings stay in your history.",
		);
		await userEvent.click(screen.getByRole("button", { name: "Keep dog" }));
		expect(removeAction).not.toHaveBeenCalled();
	});

	it("confirming in the dialog calls the remove action", async () => {
		const removeAction = vi.fn().mockResolvedValue(failure("This dog is no longer on your account.", "NOT_FOUND"));
		renderEdit(undefined, removeAction);
		await userEvent.click(screen.getByRole("button", { name: "Remove dog" }));
		const dialog = screen.getByRole("dialog");
		await userEvent.click(dialog.querySelectorAll("button")[1]);
		await waitFor(() => expect(removeAction).toHaveBeenCalledTimes(1));
		expect(await screen.findByText("This dog is no longer on your account.")).toBeInTheDocument();
	});

	it("unsaved-changes guard: asks before leaving once a value differs, not while clean or after reverting", async () => {
		const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
		renderAdd();
		const cancel = screen.getByRole("link", { name: "Cancel" });
		const clean = new MouseEvent("click", { bubbles: true, cancelable: true });
		cancel.dispatchEvent(clean);
		expect(confirm).not.toHaveBeenCalled();
		expect(clean.defaultPrevented).toBe(false);

		await userEvent.type(screen.getByLabelText(/^Notes/), "Shy");
		const dirty = new MouseEvent("click", { bubbles: true, cancelable: true });
		cancel.dispatchEvent(dirty);
		expect(confirm).toHaveBeenCalledTimes(1);
		expect(dirty.defaultPrevented).toBe(true);
		const unload = new Event("beforeunload", { cancelable: true });
		window.dispatchEvent(unload);
		expect(unload.defaultPrevented).toBe(true);

		await userEvent.clear(screen.getByLabelText(/^Notes/));
		const reverted = new MouseEvent("click", { bubbles: true, cancelable: true });
		cancel.dispatchEvent(reverted);
		expect(confirm).toHaveBeenCalledTimes(1);
		expect(reverted.defaultPrevented).toBe(false);
		confirm.mockRestore();
	});
});
