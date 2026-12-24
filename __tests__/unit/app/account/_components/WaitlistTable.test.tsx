import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { err } from "@kithamm/action-response";

const { leaveWaitlist } = vi.hoisted(() => ({ leaveWaitlist: vi.fn() }));
vi.mock("@/app/actions/waitlist", () => ({ leaveWaitlist }));

const { WaitlistTable } = await import("@/app/account/_components/WaitlistTable");

const row = (id: string, name: string) => ({
	id,
	className: "Doga",
	ownerAttends: false,
	when: "Sun 20 Dec, 10:00 to 11:00",
	context: `${name}, Doga, Sun 20 Dec at 10:00`,
	dog: { id: `dog-${id}`, name, avatar: 0 },
	status: "Number 1 in line",
	claimHref: null,
});
const rows = [row("w1", "Biscuit"), row("w2", "Juniper")];

describe("WaitlistTable", () => {
	beforeEach(() => vi.clearAllMocks());

	it("sends the row's entry id when Leave is pressed, without asking first", async () => {
		leaveWaitlist.mockResolvedValue({ ok: true });
		render(<WaitlistTable rows={rows} />);
		await userEvent.click(screen.getByRole("button", { name: /Juniper/ }));
		expect(leaveWaitlist).toHaveBeenCalledTimes(1);
		expect((leaveWaitlist.mock.calls[0][1] as FormData).get("entry")).toBe("w2");
	});

	it("shows a failure, focused, naming the place that stayed", async () => {
		leaveWaitlist.mockResolvedValue(err("We could not remove your dog from the waitlist. Try again in a moment.", "SERVER"));
		render(<WaitlistTable rows={rows} />);
		await userEvent.click(screen.getByRole("button", { name: /Juniper/ }));
		const message = await screen.findByText("We could not remove your dog from the waitlist. Try again in a moment.");
		expect(message.closest("[tabindex]")).toHaveFocus();
		expect(message.closest("[tabindex]")).toHaveTextContent("Juniper, Doga, Sun 20 Dec at 10:00");
	});
});
