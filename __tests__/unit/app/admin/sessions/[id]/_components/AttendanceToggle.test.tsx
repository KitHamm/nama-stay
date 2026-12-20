import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { markAttendance } = vi.hoisted(() => ({ markAttendance: vi.fn() }));
vi.mock("@/app/actions/attendance", () => ({ markAttendance }));

const { AttendanceToggle } = await import("@/app/admin/sessions/[id]/_components/AttendanceToggle");

const present = () => screen.getByRole("button", { name: "Present" });
const absent = () => screen.getByRole("button", { name: "Absent" });

describe("AttendanceToggle", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		markAttendance.mockResolvedValue({ ok: true, message: "Attendance saved" });
	});

	it("shows the saved mark", () => {
		render(<AttendanceToggle bookingDogId="bd1" dogName="Biscuit" mark="PRESENT" disabled={false} />);
		expect(present()).toHaveAttribute("aria-pressed", "true");
		expect(absent()).toHaveAttribute("aria-pressed", "false");
		expect(screen.getByRole("group", { name: "Attendance for Biscuit" })).toBeInTheDocument();
	});

	it("is unmarked when there is no mark", () => {
		render(<AttendanceToggle bookingDogId="bd1" dogName="Biscuit" mark={null} disabled={false} />);
		expect(present()).toHaveAttribute("aria-pressed", "false");
		expect(absent()).toHaveAttribute("aria-pressed", "false");
	});

	it("saves Present and shows it at once", async () => {
		const user = userEvent.setup();
		let finish: (value: unknown) => void = () => undefined;
		markAttendance.mockReturnValue(new Promise((resolve) => (finish = resolve)));
		render(<AttendanceToggle bookingDogId="bd1" dogName="Biscuit" mark={null} disabled={false} />);
		await user.click(present());
		expect(markAttendance).toHaveBeenCalledWith("bd1", "PRESENT");
		// While the save is still running the press is already shown.
		await waitFor(() => expect(present()).toHaveAttribute("aria-pressed", "true"));
		await act(async () => finish({ ok: true, message: "Attendance saved" }));
	});

	it("saves Absent over Present", async () => {
		const user = userEvent.setup();
		render(<AttendanceToggle bookingDogId="bd1" dogName="Biscuit" mark="PRESENT" disabled={false} />);
		await user.click(absent());
		expect(markAttendance).toHaveBeenCalledWith("bd1", "ABSENT");
	});

	it("clears the mark when the active choice is pressed again", async () => {
		const user = userEvent.setup();
		render(<AttendanceToggle bookingDogId="bd1" dogName="Biscuit" mark="PRESENT" disabled={false} />);
		await user.click(present());
		expect(markAttendance).toHaveBeenCalledWith("bd1", null);
	});

	it("reverts the button and shows an inline error when the save fails", async () => {
		const user = userEvent.setup();
		markAttendance.mockResolvedValue({ ok: false, message: "We could not save attendance. Try again.", code: "SERVER" });
		render(<AttendanceToggle bookingDogId="bd1" dogName="Biscuit" mark={null} disabled={false} />);
		await user.click(present());
		expect(await screen.findByRole("alert")).toHaveTextContent("Biscuit");
		expect(screen.getByRole("alert")).toHaveTextContent("wasn't saved");
		await waitFor(() => expect(present()).toHaveAttribute("aria-pressed", "false"));
	});

	it("reverts and shows the inline error when the save throws", async () => {
		const user = userEvent.setup();
		markAttendance.mockRejectedValue(new Error("network"));
		render(<AttendanceToggle bookingDogId="bd1" dogName="Biscuit" mark={null} disabled={false} />);
		await user.click(present());
		expect(await screen.findByRole("alert")).toHaveTextContent("wasn't saved");
		await waitFor(() => expect(present()).toHaveAttribute("aria-pressed", "false"));
	});

	it("clears an earlier error when pressed again", async () => {
		const user = userEvent.setup();
		markAttendance.mockResolvedValueOnce({ ok: false, message: "x", code: "SERVER" });
		render(<AttendanceToggle bookingDogId="bd1" dogName="Biscuit" mark={null} disabled={false} />);
		await user.click(present());
		await screen.findByRole("alert");
		await act(async () => {
			await user.click(present());
		});
		await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
	});

	it("disables both buttons and points at the hint before the session starts", async () => {
		const user = userEvent.setup();
		render(
			<>
				<p id="attendance-hint">Attendance opens when the session starts.</p>
				<AttendanceToggle bookingDogId="bd1" dogName="Biscuit" mark={null} disabled />
			</>,
		);
		expect(present()).toBeDisabled();
		expect(absent()).toBeDisabled();
		expect(present()).toHaveAccessibleDescription("Attendance opens when the session starts.");
		await user.click(present());
		expect(markAttendance).not.toHaveBeenCalled();
	});
});
