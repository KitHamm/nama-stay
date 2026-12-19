import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LiveStatus, LiveStatusRegion } from "@/components/LiveStatus";

describe("LiveStatus", () => {
	it("clears the live region when it unmounts, so the same text is announced again later", () => {
		const { container, rerender } = render(
			<LiveStatusRegion>
				<LiveStatus text="Saved." />
			</LiveStatusRegion>,
		);
		const region = container.querySelector("[aria-live='polite']");
		expect(region).toHaveTextContent("Saved.");
		rerender(<LiveStatusRegion>{null}</LiveStatusRegion>);
		expect(region).toHaveTextContent("");
		rerender(
			<LiveStatusRegion>
				<LiveStatus text="Saved." />
			</LiveStatusRegion>,
		);
		expect(region).toHaveTextContent("Saved.");
	});
});
