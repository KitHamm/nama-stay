import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DogFlash } from "@/app/dogs/_components/DogFlash";
import { LiveStatusRegion } from "@/components/LiveStatus";

describe("DogFlash", () => {
	it("shows the message as a success notice without a live role of its own", () => {
		render(
			<LiveStatusRegion>
				<DogFlash message="Biscuit has been added." />
			</LiveStatusRegion>,
		);
		expect(screen.getAllByText("Biscuit has been added.").length).toBeGreaterThan(0);
		expect(screen.queryByRole("status")).not.toBeInTheDocument();
		expect(screen.queryByRole("alert")).not.toBeInTheDocument();
	});

	it("passes the text to the layout's live region", () => {
		const { container } = render(
			<LiveStatusRegion>
				<DogFlash message="Biscuit has been updated." />
			</LiveStatusRegion>,
		);
		expect(container.querySelector("[aria-live='polite']")).toHaveTextContent("Biscuit has been updated.");
	});

	it("deletes the flash cookie on mount", () => {
		const write = vi.spyOn(document, "cookie", "set");
		render(<DogFlash message="Biscuit has been removed." />);
		// An expired cookie on the path the action set it on (/dogs, which the jsdom page isn't on, so assert the write).
		expect(write).toHaveBeenCalledTimes(1);
		const written = String(write.mock.calls[0][0]);
		expect(written).toMatch(/^dog-flash=;/);
		expect(written).toContain("Max-Age=0");
		expect(written).toContain("Path=/dogs");
		write.mockRestore();
	});
});
