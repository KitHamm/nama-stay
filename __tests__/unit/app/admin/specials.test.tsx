import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminClassType, AdminSpecial } from "@/lib/dal/admin";

const { createSpecial, updateSpecial, updateSpecialText, removeSpecial } = vi.hoisted(() => ({
	createSpecial: vi.fn(),
	updateSpecial: vi.fn(),
	updateSpecialText: vi.fn(),
	removeSpecial: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/app/actions/studio/specials", () => ({ createSpecial, updateSpecial, updateSpecialText, removeSpecial }));

const { SpecialsPanel } = await import("@/app/admin/classes/_components/SpecialsPanel");
const { AdminNoticeProvider } = await import("@/app/admin/_components/AdminNotice");
const { AdminSessionLink } = await import("@/app/admin/_components/AdminSessionLink");

const classTypes = [
	{ id: "c1", name: "Puppy Flow", durationMinutes: 40, capacity: 8 },
	{ id: "c2", name: "Doga", durationMinutes: 75, capacity: 6 },
] as unknown as AdminClassType[];
const instructors = [
	{ id: "i1", name: "Ada Paws" },
	{ id: "i2", name: "Ravi Menon" },
];

const special = (over: Partial<AdminSpecial> = {}): AdminSpecial => ({
	id: "s1",
	title: "Solstice Stretch",
	note: "Bring a lantern.",
	startsAt: new Date("2027-01-03T15:00:00Z"),
	endsAt: new Date("2027-01-03T16:30:00Z"),
	capacity: 8,
	bookedDogs: 0,
	locked: false,
	classType: { id: "c1", name: "Puppy Flow" },
	instructor: { id: "i2", name: "Ravi Menon" },
	...over,
});

const panel = (specials: AdminSpecial[]) =>
	render(
		<AdminNoticeProvider>
			<SpecialsPanel
				specials={specials}
				classTypes={classTypes}
				instructors={instructors}
				dateRange={{ min: "2026-12-19", max: "2027-01-16" }}
			/>
		</AdminNoticeProvider>,
	);

const openAdd = async (user: ReturnType<typeof userEvent.setup>) => {
	await user.click(screen.getByRole("button", { name: "Add special session" }));
	return screen.getByRole("dialog", { name: "Add special session" });
};
const openEdit = async (user: ReturnType<typeof userEvent.setup>) => {
	await user.click(screen.getByRole("button", { name: /^Edit\s*Solstice Stretch$/ }));
	return screen.getByRole("dialog", { name: "Edit special session" });
};
const submitted = (mock: typeof createSpecial, argument: number) => Object.fromEntries(mock.mock.calls[0][argument] as FormData);

describe("the Special sessions tab", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
			this.setAttribute("open", "");
		};
		HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
			this.removeAttribute("open");
			this.dispatchEvent(new Event("close"));
		};
	});

	it("lists date and time, title, class, instructor and booked count, the title linking to the session", () => {
		panel([special({ bookedDogs: 3 }), special({ id: "s2", title: "Second" })]);
		const rows = screen.getAllByRole("row").slice(1);
		expect(rows).toHaveLength(2);
		for (const text of ["Sun 3 Jan", "15:00", "Puppy Flow", "Ravi Menon", "3/8"]) expect(rows[0]).toHaveTextContent(text);
		expect(within(rows[0]).getByRole("link", { name: "Solstice Stretch" })).toHaveAttribute("href", "/admin/sessions/s1");
		expect(rows[1]).toHaveTextContent("Second");
	});

	it("shows an empty state with no table when there are none", () => {
		panel([]);
		expect(screen.getByText("No special sessions")).toBeInTheDocument();
		expect(screen.queryByRole("table")).not.toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Add special session" })).toBeInTheDocument();
	});

	it("fills length and capacity from the class picked, and lets the admin change them", async () => {
		const user = userEvent.setup();
		panel([]);
		const dialog = await openAdd(user);
		const length = within(dialog).getByLabelText(/Length/);
		const capacity = within(dialog).getByLabelText(/Capacity/);
		expect(length).toHaveValue("40");
		expect(capacity).toHaveValue("8");
		await user.selectOptions(within(dialog).getByLabelText(/^Class/), "c2");
		expect(length).toHaveValue("75");
		expect(capacity).toHaveValue("6");
		await user.clear(capacity);
		await user.type(capacity, "12");
		expect(capacity).toHaveValue("12");
		expect(length).toHaveValue("75");
	});

	it("submits the form, closes the dialog and flashes the success", async () => {
		createSpecial.mockResolvedValue({ ok: true, message: "Special session added." });
		const user = userEvent.setup();
		panel([]);
		const dialog = await openAdd(user);
		await user.type(within(dialog).getByLabelText(/^Title/), "Midsummer");
		await user.type(within(dialog).getByLabelText(/^Date/), "2027-01-02");
		await user.click(within(dialog).getByRole("button", { name: "Add special session" }));
		await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
		expect(screen.getAllByText("Special session added.").length).toBeGreaterThan(0);
		expect(submitted(createSpecial, 1)).toMatchObject({
			title: "Midsummer",
			note: "",
			classTypeId: "c1",
			instructorId: "i1",
			date: "2027-01-02",
			startTime: "09:30",
			durationMinutes: "40",
			capacity: "8",
		});
	});

	it("disables submit while the save is pending", async () => {
		let finish!: (result: unknown) => void;
		createSpecial.mockReturnValue(new Promise((resolve) => (finish = resolve)));
		const user = userEvent.setup();
		panel([]);
		const dialog = await openAdd(user);
		await user.click(within(dialog).getByRole("button", { name: "Add special session" }));
		expect(await within(dialog).findByRole("button", { name: /Adding/ })).toBeDisabled();
		// Let the save finish: React holds later transitions back while an async action is still open.
		finish({ ok: true, message: "Special session added." });
		await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
	});

	it("shows field errors inline and in a summary, keeping the dialog and what was typed", async () => {
		createSpecial.mockResolvedValue({
			ok: false,
			code: "VALIDATION",
			message: "Fix the problems with this form.",
			fields: { title: "Enter a title.", date: "Pick a date." },
		});
		const user = userEvent.setup();
		panel([]);
		const dialog = await openAdd(user);
		await user.type(within(dialog).getByLabelText(/^Note/), "Keep me");
		await user.click(within(dialog).getByRole("button", { name: "Add special session" }));
		expect(await within(dialog).findAllByText("Enter a title.")).toHaveLength(2);
		expect(within(dialog).getAllByText("Pick a date.")).toHaveLength(2);
		expect(within(dialog).getByLabelText(/^Title/)).toHaveAttribute("aria-invalid", "true");
		expect(within(dialog).getByLabelText(/^Note/)).toHaveValue("Keep me");
	});

	it("shows the limit's refusal as a message in the dialog", async () => {
		createSpecial.mockResolvedValue({ ok: false, code: "CONFLICT", message: "You can have up to 6 upcoming special sessions." });
		const user = userEvent.setup();
		panel([]);
		const dialog = await openAdd(user);
		await user.click(within(dialog).getByRole("button", { name: "Add special session" }));
		expect(await within(dialog).findByText("You can have up to 6 upcoming special sessions.")).toBeInTheDocument();
	});

	it.each([
		["field errors", { ok: false, code: "VALIDATION", message: "Fix the problems with this form.", fields: { date: "Pick a date." } }],
		["a refusal message", { ok: false, code: "INTERNAL", message: "The save failed. Try again." }],
	])("keeps the class and instructor picked when an add is refused with %s, and sends them again", async (_, refusal) => {
		createSpecial.mockResolvedValue(refusal);
		const user = userEvent.setup();
		panel([]);
		const dialog = await openAdd(user);
		await user.selectOptions(within(dialog).getByLabelText(/^Class/), "c2");
		await user.selectOptions(within(dialog).getByLabelText(/^Instructor/), "i2");
		await user.click(within(dialog).getByRole("button", { name: "Add special session" }));
		await within(dialog).findByRole("alert");

		expect(within(dialog).getByLabelText(/^Class/)).toHaveValue("c2");
		expect(within(dialog).getByLabelText(/^Instructor/)).toHaveValue("i2");

		await user.click(within(dialog).getByRole("button", { name: "Add special session" }));
		await waitFor(() => expect(createSpecial).toHaveBeenCalledTimes(2));
		expect(Object.fromEntries(createSpecial.mock.calls[1][1] as FormData)).toMatchObject({
			classTypeId: "c2",
			instructorId: "i2",
			durationMinutes: "75",
			capacity: "6",
		});
	});

	it("keeps the saved class and instructor when an edit is refused, so saving again doesn't change them", async () => {
		updateSpecial.mockResolvedValue({ ok: false, code: "INTERNAL", message: "The save failed. Try again." });
		const user = userEvent.setup();
		panel([special({ classType: { id: "c2", name: "Doga" } })]);
		const dialog = await openEdit(user);
		await user.click(within(dialog).getByRole("button", { name: "Save" }));
		await within(dialog).findByRole("alert");

		expect(within(dialog).getByLabelText(/^Class/)).toHaveValue("c2");
		expect(within(dialog).getByLabelText(/^Instructor/)).toHaveValue("i2");

		await user.click(within(dialog).getByRole("button", { name: "Save" }));
		await waitFor(() => expect(updateSpecial).toHaveBeenCalledTimes(2));
		expect(Object.fromEntries(updateSpecial.mock.calls[1][2] as FormData)).toMatchObject({
			classTypeId: "c2",
			instructorId: "i2",
		});
	});

	it("starts an edit from the saved values, with London times, and can remove it after a confirmation", async () => {
		removeSpecial.mockResolvedValue({ ok: true, message: "Solstice Stretch has been removed." });
		const user = userEvent.setup();
		panel([special()]);
		const dialog = await openEdit(user);
		expect(within(dialog).getByLabelText(/^Title/)).toHaveValue("Solstice Stretch");
		expect(within(dialog).getByLabelText(/^Note/)).toHaveValue("Bring a lantern.");
		expect(within(dialog).getByLabelText(/^Date/)).toHaveValue("2027-01-03");
		expect(within(dialog).getByLabelText(/Start time/)).toHaveValue("15:00");
		expect(within(dialog).getByLabelText(/Length/)).toHaveValue("90");
		expect(within(dialog).getByLabelText(/^Instructor/)).toHaveValue("i2");
		await user.click(within(dialog).getByRole("button", { name: "Remove" }));
		expect(removeSpecial).not.toHaveBeenCalled();
		await user.click(screen.getByRole("button", { name: "Remove special session" }));
		await waitFor(() => expect(removeSpecial).toHaveBeenCalledWith("s1"));
		expect((await screen.findAllByText("Solstice Stretch has been removed.")).length).toBeGreaterThan(0);
	});

	it("saves an unbooked edit through the full update", async () => {
		updateSpecial.mockResolvedValue({ ok: true, message: "Special session saved." });
		const user = userEvent.setup();
		panel([special()]);
		const dialog = await openEdit(user);
		await user.click(within(dialog).getByRole("button", { name: "Save" }));
		await waitFor(() => expect(updateSpecial).toHaveBeenCalled());
		expect(updateSpecial.mock.calls[0][0]).toBe("s1");
		expect(updateSpecialText).not.toHaveBeenCalled();
	});

	it("offers only title and note once a dog is in, with no Remove, and saves them as text", async () => {
		updateSpecialText.mockResolvedValue({ ok: true, message: "Special session saved." });
		const user = userEvent.setup();
		panel([special({ locked: true, bookedDogs: 1 })]);
		const dialog = await openEdit(user);
		expect(within(dialog).getByLabelText(/^Title/)).toBeInTheDocument();
		expect(within(dialog).getByLabelText(/^Note/)).toBeInTheDocument();
		for (const label of [/^Class/, /^Instructor/, /^Date/, /Start time/, /Length/, /Capacity/]) {
			expect(within(dialog).queryByLabelText(label)).not.toBeInTheDocument();
		}
		expect(within(dialog).queryByRole("button", { name: "Remove" })).not.toBeInTheDocument();
		expect(dialog).toHaveTextContent("only the title and note can change");
		await user.click(within(dialog).getByRole("button", { name: "Save" }));
		await waitFor(() => expect(updateSpecialText).toHaveBeenCalled());
		expect(updateSpecial).not.toHaveBeenCalled();
	});

	it("limits the title field to the same length the action accepts", async () => {
		const user = userEvent.setup();
		panel([]);
		const dialog = await openAdd(user);
		expect(within(dialog).getByLabelText(/^Title/)).toHaveAttribute("maxlength", "60");
	});

	it("links to the session page from a locked special's form", async () => {
		const user = userEvent.setup();
		panel([special({ locked: true, bookedDogs: 1 })]);
		const dialog = await openEdit(user);
		expect(within(dialog).getByRole("link", { name: "Go to the session page" })).toHaveAttribute("href", "/admin/sessions/s1");
	});

	it("gives the session page link a 44px touch target and no underline", async () => {
		const user = userEvent.setup();
		panel([special({ locked: true, bookedDogs: 1 })]);
		const dialog = await openEdit(user);
		const link = within(dialog).getByRole("link", { name: "Go to the session page" });
		expect(link).toHaveClass("inline-flex", "min-h-11", "items-center");
		expect(link).not.toHaveClass("underline");
	});

	it("has no session page link in the form of an unbooked special", async () => {
		const user = userEvent.setup();
		panel([special()]);
		const dialog = await openEdit(user);
		expect(within(dialog).queryByRole("link", { name: "Go to the session page" })).not.toBeInTheDocument();
	});

	it.each([
		[5, false],
		[6, true],
	])("with %i upcoming specials, says the limit is reached before the form is filled in: %s", (count, shown) => {
		panel(Array.from({ length: count }, (_, index) => special({ id: `s${index}`, title: `Special ${index}` })));
		const message = screen.queryByText("You can have up to 6 upcoming special sessions. Remove or cancel one to add another.");
		if (shown) expect(message).toBeInTheDocument();
		else expect(message).not.toBeInTheDocument();
		// The action is still the real check, so the button stays.
		expect(screen.getByRole("button", { name: "Add special session" })).toBeEnabled();
	});

	describe("when a change or removal is refused", () => {
		const tree = (specials: AdminSpecial[]) => (
			<AdminNoticeProvider>
				<SpecialsPanel
					specials={specials}
					classTypes={classTypes}
					instructors={instructors}
					dateRange={{ min: "2026-12-19", max: "2027-01-16" }}
				/>
			</AdminNoticeProvider>
		);
		const gone = { ok: false, code: "NOT_FOUND", message: "This special session is no longer on the timetable." };
		const started = { ok: false, code: "CONFLICT", message: "This special session has already started, so it can't be changed." };
		const cancelled = { ok: false, code: "CONFLICT", message: "This special session was cancelled, so it can't be changed." };
		const booked = {
			ok: false,
			code: "CONFLICT",
			message: "A dog is booked, held or waiting in this session, so only its title and note can change. Nothing was saved.",
		};
		const bookedRemove = {
			ok: false,
			code: "CONFLICT",
			message: "A dog is booked, held or waiting in this session, so it can't be removed. Cancel the session instead.",
		};
		const leftList: [string, typeof gone][] = [
			["gone", gone],
			["started", started],
			["cancelled", cancelled],
		];

		const remove = async (user: ReturnType<typeof userEvent.setup>, dialog: HTMLElement) => {
			await user.click(within(dialog).getByRole("button", { name: "Remove" }));
			await user.click(screen.getByRole("button", { name: "Remove special session" }));
		};
		const save = (user: ReturnType<typeof userEvent.setup>, dialog: HTMLElement) =>
			user.click(within(dialog).getByRole("button", { name: "Save" }));

		// The page behind an open modal is inert in a browser, which jsdom doesn't model: record what was open as focus moved.
		const watchFocus = (message: string) => {
			const openDialogs: number[] = [];
			document.addEventListener("focusin", (event) => {
				const target = event.target as HTMLElement;
				if (!target.closest("dialog") && target.textContent?.includes(message)) {
					openDialogs.push(document.querySelectorAll("dialog[open]").length);
				}
			});
			return openDialogs;
		};

		const expectNotice = async (message: string, openDialogs: number[]) => {
			await waitFor(() => expect(screen.queryByRole("dialog", { name: "Edit special session" })).not.toBeInTheDocument());
			await waitFor(() => expect(document.activeElement).toHaveTextContent(message));
			expect(document.activeElement?.closest("dialog")).toBeNull();
			expect(openDialogs).toEqual([0]);
		};

		describe.each(leftList)("because the special is %s", (_reason, refusal) => {
			it.each([
				["a save", false, updateSpecial, save],
				["a title and note save", true, updateSpecialText, save],
				["a removal", false, removeSpecial, remove],
			])("closes the dialog after %s and shows why in a focused notice", async (_what, locked, action, act) => {
				action.mockResolvedValue(refusal);
				const user = userEvent.setup();
				panel([special({ locked })]);
				const dialog = await openEdit(user);
				const openDialogs = watchFocus(refusal.message);
				await act(user, dialog);
				await expectNotice(refusal.message, openDialogs);
			});

			it.each([
				["a save", updateSpecial, save],
				["a removal", removeSpecial, remove],
			])("still shows why after %s when the row has already left the list", async (_what, action, act) => {
				let finish!: (result: unknown) => void;
				action.mockReturnValue(new Promise((resolve) => (finish = resolve)));
				const user = userEvent.setup();
				const view = render(tree([special()]));
				const dialog = await openEdit(user);
				await act(user, dialog);
				await waitFor(() => expect(action).toHaveBeenCalled());
				view.rerender(tree([]));
				finish(refusal);
				await waitFor(() => expect(document.activeElement).toHaveTextContent(refusal.message));
				expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
			});
		});

		it.each([
			["a save", booked, updateSpecial, save],
			["a removal", bookedRemove, removeSpecial, remove],
		])(
			"keeps the dialog open with the message after %s of a now booked special, then offers only title and note",
			async (_what, refusal, action, act) => {
				action.mockResolvedValue(refusal);
				const user = userEvent.setup();
				const view = render(tree([special()]));
				const dialog = await openEdit(user);
				await act(user, dialog);
				const alert = await within(dialog).findByRole("alert");
				expect(alert).toHaveTextContent(refusal.message);
				await waitFor(() => expect(alert).toHaveFocus());

				view.rerender(tree([special({ locked: true, bookedDogs: 1 })]));
				expect(screen.getByRole("dialog", { name: "Edit special session" })).toBe(dialog);
				expect(within(dialog).getByRole("alert")).toHaveTextContent(refusal.message);
				expect(within(dialog).getByLabelText(/^Title/)).toBeInTheDocument();
				expect(within(dialog).queryByLabelText(/^Date/)).not.toBeInTheDocument();
				expect(within(dialog).queryByRole("button", { name: "Remove" })).not.toBeInTheDocument();
				// The message is in the dialog only, not repeated as a notice behind it.
				expect(screen.getAllByText(refusal.message)).toHaveLength(1);
			},
		);

		it.each([
			["a refusal message", { ok: false, code: "INTERNAL", message: "The save failed. Try again." }, "The save failed. Try again."],
			[
				"field errors",
				{ ok: false, code: "VALIDATION", message: "Fix the problems with this form.", fields: { date: "Pick a date." } },
				"Pick a date.",
			],
		])("replaces a refused removal's message with the next save's %s", async (_what, result, shown) => {
			removeSpecial.mockResolvedValue(bookedRemove);
			updateSpecial.mockResolvedValue(result);
			const user = userEvent.setup();
			panel([special()]);
			const dialog = await openEdit(user);
			await remove(user, dialog);
			await within(dialog).findByText(bookedRemove.message);
			await save(user, dialog);
			expect((await within(dialog).findAllByText(shown)).length).toBeGreaterThan(0);
			expect(within(dialog).queryByText(bookedRemove.message)).not.toBeInTheDocument();
		});

		it("shows a refused removal's message in place of the last save's field errors", async () => {
			updateSpecial.mockResolvedValue({
				ok: false,
				code: "VALIDATION",
				message: "Fix the problems with this form.",
				fields: { date: "Pick a date." },
			});
			removeSpecial.mockResolvedValue(bookedRemove);
			const user = userEvent.setup();
			panel([special()]);
			const dialog = await openEdit(user);
			await save(user, dialog);
			await within(dialog).findAllByText("Pick a date.");
			await remove(user, dialog);
			await waitFor(() => expect(within(dialog).getByRole("alert")).toHaveTextContent(bookedRemove.message));
			await waitFor(() => expect(within(dialog).getByRole("alert")).toHaveFocus());
		});
	});
});

describe("a special on the admin week", () => {
	const weekSession = {
		id: "s1",
		startsAt: new Date("2027-01-03T15:00:00Z"),
		endsAt: new Date("2027-01-03T16:30:00Z"),
		capacity: 8,
		className: "Solstice Stretch",
		bookedDogs: 5,
		special: { classTypeName: "Doga" },
	};

	it("is marked Special, with its title, class and count", () => {
		render(<AdminSessionLink session={weekSession} past={false} />);
		const link = screen.getByRole("link");
		expect(link).toHaveTextContent("Solstice Stretch");
		expect(link).toHaveTextContent("Doga");
		expect(link).toHaveTextContent("5/8 booked");
		expect(within(link).getByText("Special")).toBeInTheDocument();
	});

	it("keeps the card's spacing and rounded corners", () => {
		render(<AdminSessionLink session={weekSession} past={false} />);
		expect(screen.getByRole("link")).toHaveClass("gap-1", "rounded-sm");
	});
});
