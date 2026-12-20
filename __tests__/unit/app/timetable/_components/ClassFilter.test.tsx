import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { push, searchParams } = vi.hoisted(() => ({ push: vi.fn(), searchParams: { current: new URLSearchParams() } }));
vi.mock("next/navigation", () => ({
	useRouter: () => ({ push, replace: vi.fn(), prefetch: vi.fn() }),
	useSearchParams: () => searchParams.current,
}));
vi.mock("next/form", () => ({
	default: ({ action, children, className }: { action: string; children: React.ReactNode; className?: string; scroll?: boolean }) => (
		<form action={action} method="get" className={className}>
			{children}
		</form>
	),
}));

const { ClassFilter } = await import("@/app/timetable/_components/ClassFilter");

const OPTIONS = [
	{ slug: "puppy-flow", name: "Puppy Flow" },
	{ slug: "doga", name: "Doga" },
];

describe("ClassFilter", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		searchParams.current = new URLSearchParams();
	});

	it("lists All classes first, then the options in order", () => {
		render(<ClassFilter options={OPTIONS} />);
		const options = screen.getAllByRole("option").map((o) => o.textContent);
		expect(options).toEqual(["All classes", "Puppy Flow", "Doga"]);
	});

	it("is a GET form to /timetable with a class field and a Show button", () => {
		render(<ClassFilter options={OPTIONS} />);
		const select = screen.getByRole("combobox", { name: "Class" });
		expect(select).toHaveAttribute("name", "class");
		const form = select.closest("form");
		expect(form).toHaveAttribute("action", "/timetable");
		expect((form?.getAttribute("method") ?? "get").toLowerCase()).toBe("get");
		expect(screen.getByRole("button", { name: "Show" })).toHaveAttribute("type", "submit");
	});

	it("selects the class in the URL", () => {
		searchParams.current = new URLSearchParams("class=doga");
		render(<ClassFilter options={OPTIONS} />);
		expect(screen.getByRole("combobox", { name: "Class" })).toHaveValue("doga");
	});

	it("shows All classes for an unknown slug", () => {
		searchParams.current = new URLSearchParams("class=nope");
		render(<ClassFilter options={OPTIONS} />);
		expect(screen.getByRole("combobox", { name: "Class" })).toHaveValue("");
	});

	it("shows All classes for a repeated param", () => {
		searchParams.current = new URLSearchParams("class=doga&class=puppy-flow");
		render(<ClassFilter options={OPTIONS} />);
		expect(screen.getByRole("combobox", { name: "Class" })).toHaveValue("");
	});

	it("pushes the class URL without scrolling when the select changes", () => {
		render(<ClassFilter options={OPTIONS} />);
		fireEvent.change(screen.getByRole("combobox", { name: "Class" }), { target: { value: "doga" } });
		expect(push).toHaveBeenCalledWith("/timetable?class=doga", { scroll: false });
	});

	it("pushes /timetable without scrolling when All classes is chosen", () => {
		searchParams.current = new URLSearchParams("class=doga");
		render(<ClassFilter options={OPTIONS} />);
		fireEvent.change(screen.getByRole("combobox", { name: "Class" }), { target: { value: "" } });
		expect(push).toHaveBeenCalledWith("/timetable", { scroll: false });
	});
});
