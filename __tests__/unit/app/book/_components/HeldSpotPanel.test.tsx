import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { err, errPayload } from "@kithamm/action-response";
import { HeldSpotPanel } from "@/app/book/_components/HeldSpotPanel";
import type { BookingProblemPayload } from "@/lib/bookings/booking-rules";

const hold = (id: string, name: string) => ({
	dog: { id, name, breed: "Beagle", ageYears: 6, notes: null, avatar: 0 },
	until: "2026-12-19T14:00:00.000Z",
	untilLabel: "14:00",
});
const HOLDS = [hold("d1", "Biscuit"), hold("d2", "Juniper")];
const CONTEXT = "Doga, Sun 20 Dec at 10:00";

type Props = Parameters<typeof HeldSpotPanel>[0];

function setup(over: Partial<Props> = {}) {
	const claimAction = vi.fn(async () => err("We could not save your booking. Try again in a moment.", "SERVER"));
	const declineAction = vi.fn(async () => err("We could not give up the spot. Try again in a moment.", "SERVER"));
	const props: Props = {
		holds: HOLDS,
		context: CONTEXT,
		claimAction: claimAction as unknown as Props["claimAction"],
		declineAction: declineAction as unknown as Props["declineAction"],
		children: <p>the usual panel</p>,
		...over,
	};
	return { claimAction, declineAction, props, ...render(<HeldSpotPanel {...props} />) };
}

const refusal = (kind: "hold-ended" | "started", title: string, selected: string[]) =>
	errPayload(title, { problem: { kind }, selected } satisfies BookingProblemPayload, "CONFLICT");

describe("HeldSpotPanel", () => {
	beforeEach(() => {
		HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
			this.setAttribute("open", "");
		};
		HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
			this.removeAttribute("open");
			this.dispatchEvent(new Event("close"));
		};
	});

	it("claims the ticked dogs, sending each hold's shown deadline", async () => {
		const { claimAction } = setup();
		await userEvent.click(screen.getByRole("checkbox", { name: /Juniper/ }));
		await userEvent.click(screen.getByRole("button", { name: new RegExp(`^Claim spot\\s?${CONTEXT}$`) }));
		const data = (claimAction.mock.calls[0] as unknown as [unknown, FormData])[1];
		expect(data.getAll("dog")).toEqual(["d1"]);
		expect(data.get("until:d1")).toBe(HOLDS[0].until);
	});

	it("reads Claiming… while the claim is pending", async () => {
		let answer!: () => void;
		const claimAction = vi.fn(
			() =>
				new Promise((resolve) => {
					answer = () => resolve(err("We could not save your booking. Try again in a moment.", "SERVER"));
				}),
		);
		setup({ claimAction: claimAction as unknown as Props["claimAction"] });
		await userEvent.click(screen.getByRole("button", { name: /^Claim spot/ }));
		expect(screen.getByRole("button", { name: "Claiming…" })).toBeInTheDocument();
		expect(screen.queryByRole("button", { name: /^Claim spot/ })).not.toBeInTheDocument();
		await act(async () => answer());
		expect(screen.getByRole("button", { name: /^Claim spot/ })).toBeInTheDocument();
	});

	it("keeps the ticks and focuses the message after a failed claim", async () => {
		setup();
		await userEvent.click(screen.getByRole("checkbox", { name: /Juniper/ }));
		await userEvent.click(screen.getByRole("button", { name: /^Claim spot/ }));
		const message = await screen.findByText("We could not save your booking. Try again in a moment.");
		expect(message.closest("[tabindex]")).toHaveFocus();
		expect(screen.getByRole("checkbox", { name: /Biscuit/ })).toBeChecked();
		expect(screen.getByRole("checkbox", { name: /Juniper/ })).not.toBeChecked();
	});

	it("keeps the message when the hold it was about has gone", async () => {
		const claimAction = vi.fn(async () => refusal("hold-ended", "This hold has ended.", ["d1"]));
		const { props, rerender } = setup({ claimAction: claimAction as unknown as Props["claimAction"] });
		await userEvent.click(screen.getByRole("button", { name: /^Claim spot/ }));
		await screen.findByText("This hold has ended.");

		rerender(<HeldSpotPanel {...props} holds={[]} />);

		expect(screen.getByText("This hold has ended.")).toBeInTheDocument();
		expect(screen.getByText("the usual panel")).toBeInTheDocument();
		expect(screen.queryByRole("button", { name: /^Claim spot/ })).not.toBeInTheDocument();
	});

	it("shows only the started state when the claim is too late for the session", async () => {
		const claimAction = vi.fn(async () => refusal("started", "This session has already started.", ["d1"]));
		setup({ claimAction: claimAction as unknown as Props["claimAction"] });
		await userEvent.click(screen.getByRole("button", { name: /^Claim spot/ }));
		expect(await screen.findByText("Choose a later session from the timetable.")).toBeInTheDocument();
		expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
		expect(screen.queryByText("the usual panel")).not.toBeInTheDocument();
	});

	it("asks before declining, and Keep gives nothing up", async () => {
		const { declineAction } = setup();
		await userEvent.click(screen.getByRole("button", { name: /^Decline/ }));
		expect(screen.getByRole("dialog", { name: "Give up these spots?" })).toHaveTextContent("Biscuit and Juniper");
		expect(declineAction).not.toHaveBeenCalled();
		await userEvent.click(screen.getByRole("button", { name: "Keep spots" }));
		expect(declineAction).not.toHaveBeenCalled();
	});

	it("declines all the held dogs, ticked or not, and focuses a failure", async () => {
		const { declineAction } = setup();
		await userEvent.click(screen.getByRole("checkbox", { name: /Juniper/ }));
		await userEvent.click(screen.getByRole("button", { name: /^Decline/ }));
		await userEvent.click(screen.getByRole("button", { name: "Give up spots" }));
		expect(declineAction).toHaveBeenCalledWith(["d1", "d2"]);
		const message = await screen.findByText("We could not give up the spot. Try again in a moment.");
		expect(message.closest("[tabindex]")).toHaveFocus();
	});

	const CLAIM_FAILURE = "We could not save your booking. Try again in a moment.";
	const DECLINE_FAILURE = "We could not give up the spot. Try again in a moment.";
	const claim = () => userEvent.click(screen.getByRole("button", { name: /^Claim spot/ }));
	const decline = async () => {
		await userEvent.click(screen.getByRole("button", { name: /^Decline/ }));
		await userEvent.click(screen.getByRole("button", { name: "Give up spots" }));
	};

	it("shows the decline's failure, not the older claim's, when a decline fails after a claim", async () => {
		setup();
		await claim();
		await screen.findByText(CLAIM_FAILURE);
		await decline();
		const message = await screen.findByText(DECLINE_FAILURE);
		expect(message.closest("[tabindex]")).toHaveFocus();
		expect(screen.queryByText(CLAIM_FAILURE)).not.toBeInTheDocument();
	});

	it("shows the claim's failure, not the older decline's, when a claim fails after a decline", async () => {
		setup();
		await decline();
		await screen.findByText(DECLINE_FAILURE);
		await claim();
		const message = await screen.findByText(CLAIM_FAILURE);
		expect(message.closest("[tabindex]")).toHaveFocus();
		expect(screen.queryByText(DECLINE_FAILURE)).not.toBeInTheDocument();
	});

	it("words one held spot in the singular", async () => {
		setup({ holds: [HOLDS[0]] });
		expect(screen.getByText("If you do nothing, the spot passes to the next dog in line.")).toBeInTheDocument();
		await userEvent.click(screen.getByRole("button", { name: /^Decline/ }));
		expect(screen.getByRole("dialog", { name: "Give up this spot?" })).toBeInTheDocument();
	});
});
