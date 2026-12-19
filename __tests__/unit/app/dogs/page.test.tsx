import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { requireOwnerPage, listOwnerDogs, countOwnerDogs, findOwnerDog, cookieGet, notFound } = vi.hoisted(() => ({
	requireOwnerPage: vi.fn(),
	listOwnerDogs: vi.fn(),
	countOwnerDogs: vi.fn(),
	findOwnerDog: vi.fn(),
	cookieGet: vi.fn(),
	notFound: vi.fn(() => {
		throw new Error("NOT_FOUND");
	}),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/dal", () => ({ requireOwnerPage }));
vi.mock("@/lib/dal/dogs", () => ({ listOwnerDogs, countOwnerDogs, findOwnerDog }));
vi.mock("@/app/actions/dogs", () => ({ createDog: vi.fn(), updateDog: vi.fn(), removeDog: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: cookieGet }) }));
vi.mock("next/navigation", () => ({ notFound }));

const { default: DogsPage, metadata } = await import("@/app/dogs/page");
const { default: NewDogPage } = await import("@/app/dogs/new/page");
const { default: EditDogPage } = await import("@/app/dogs/[id]/edit/page");
const { LiveStatusRegion } = await import("@/components/LiveStatus");

const dog = (i: number, over: Partial<{ ageYears: number; notes: string | null }> = {}) => ({
	id: `d${i}`,
	name: `Dog ${i}`,
	breed: "Beagle",
	ageYears: 6,
	notes: "Notes",
	avatar: i % 8,
	...over,
});

async function renderList() {
	const ui = await DogsPage();
	return render(<LiveStatusRegion>{ui}</LiveStatusRegion>);
}

describe("My dogs page", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		cookieGet.mockReturnValue(undefined);
	});

	it("gates on the owner page check for /dogs", async () => {
		listOwnerDogs.mockResolvedValue([]);
		await renderList();
		expect(requireOwnerPage).toHaveBeenCalledWith("/dogs");
		expect(metadata).toMatchObject({ title: "My dogs" });
	});

	it("shows the header, a card per dog in the given order and one Add a dog button", async () => {
		listOwnerDogs.mockResolvedValue([dog(1), dog(2, { ageYears: 0, notes: null })]);
		await renderList();
		expect(screen.getByRole("heading", { level: 1, name: "Your dogs" })).toBeInTheDocument();
		expect(screen.getByText("Tell us about each dog once. You can then book any of them in a click.")).toBeInTheDocument();
		expect(screen.getAllByRole("article").map((a) => a.getAttribute("aria-labelledby"))).toEqual(["dog-d1", "dog-d2"]);
		expect(screen.getByText("Beagle, under 1 year")).toBeInTheDocument();
		expect(screen.getByText("No notes.")).toBeInTheDocument();
		const add = screen.getAllByRole("link", { name: /Add a dog/ });
		expect(add).toHaveLength(1);
		expect(add[0]).toHaveAttribute("href", "/dogs/new");
	});

	it("with no dogs shows the empty state with one Add a dog button and none in the header", async () => {
		listOwnerDogs.mockResolvedValue([]);
		await renderList();
		expect(screen.getByText("No dogs yet")).toBeInTheDocument();
		expect(screen.getByText("Add your first dog to start booking. It takes a minute.")).toBeInTheDocument();
		expect(screen.getAllByRole("link", { name: /Add a dog/ })).toHaveLength(1);
		expect(screen.queryByRole("article")).not.toBeInTheDocument();
	});

	it("with 9 dogs still offers Add a dog", async () => {
		listOwnerDogs.mockResolvedValue(Array.from({ length: 9 }, (_, i) => dog(i)));
		await renderList();
		expect(screen.getByRole("link", { name: /Add a dog/ })).toBeInTheDocument();
		expect(screen.queryByText(/the most one account can hold/)).not.toBeInTheDocument();
	});

	it("with 10 dogs replaces the button with the note", async () => {
		listOwnerDogs.mockResolvedValue(Array.from({ length: 10 }, (_, i) => dog(i)));
		await renderList();
		expect(screen.getByText("You have 10 dogs, the most one account can hold. Remove one to add another.")).toBeInTheDocument();
		expect(screen.queryByRole("link", { name: /Add a dog/ })).not.toBeInTheDocument();
		expect(screen.getAllByRole("article")).toHaveLength(10);
	});

	it("shows the flash from the cookie and passes its text to the live region", async () => {
		listOwnerDogs.mockResolvedValue([dog(1)]);
		cookieGet.mockReturnValue({ value: JSON.stringify({ kind: "added", name: "Biscuit" }) });
		const { container } = await renderList();
		expect(screen.getAllByText("Biscuit has been added.").length).toBeGreaterThan(0);
		expect(container.querySelector("[aria-live='polite']")).toHaveTextContent("Biscuit has been added.");
		expect(cookieGet).toHaveBeenCalledWith("dog-flash");
	});

	it.each([["{bad"], [JSON.stringify({ kind: "nuked", name: "Biscuit" })], [JSON.stringify({ kind: "added", name: "x".repeat(31) })]])(
		"shows no flash for a malformed cookie %s",
		async (value) => {
			listOwnerDogs.mockResolvedValue([dog(1)]);
			cookieGet.mockReturnValue({ value });
			const { container } = await renderList();
			expect(container.querySelector("[aria-live='polite']")).toBeEmptyDOMElement();
			expect(screen.queryByText(/has been/)).not.toBeInTheDocument();
		},
	);
});

describe("Add a dog page", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	it("gates for /dogs/new and shows the form with a breadcrumb back to My dogs", async () => {
		countOwnerDogs.mockResolvedValue(3);
		render(await NewDogPage());
		expect(requireOwnerPage).toHaveBeenCalledWith("/dogs/new");
		expect(screen.getByRole("heading", { level: 1, name: "Add a dog" })).toBeInTheDocument();
		expect(screen.getByRole("link", { name: /My dogs/ })).toHaveAttribute("href", "/dogs");
		expect(screen.getByRole("button", { name: "Add dog" })).toBeInTheDocument();
		expect(screen.getByRole("radio", { name: "Avatar 1" })).toBeChecked();
	});

	it("shows the form at 9 dogs", async () => {
		countOwnerDogs.mockResolvedValue(9);
		render(await NewDogPage());
		expect(screen.getByRole("button", { name: "Add dog" })).toBeInTheDocument();
	});

	it("shows the cap note instead of the form at 10 dogs", async () => {
		countOwnerDogs.mockResolvedValue(10);
		render(await NewDogPage());
		expect(screen.getByText("You have 10 dogs, the most one account can hold. Remove one to add another.")).toBeInTheDocument();
		expect(screen.queryByRole("button", { name: "Add dog" })).not.toBeInTheDocument();
		expect(screen.queryByLabelText(/^Name/)).not.toBeInTheDocument();
	});
});

describe("Edit a dog page", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});

	const params = (id: string) => ({ params: Promise.resolve({ id }) }) as unknown as Parameters<typeof EditDogPage>[0];

	it("is titled Edit <name> and filled in, and looks the dog up by the url id", async () => {
		findOwnerDog.mockResolvedValue(dog(1, { ageYears: 0, notes: null }));
		render(await EditDogPage(params("d1")));
		expect(findOwnerDog).toHaveBeenCalledWith("d1");
		expect(requireOwnerPage).toHaveBeenCalledWith("/dogs/d1/edit");
		expect(screen.getByRole("heading", { level: 1, name: "Edit Dog 1" })).toBeInTheDocument();
		expect(screen.getByLabelText(/^Name/)).toHaveValue("Dog 1");
		expect(screen.getByLabelText(/^Age in years/)).toHaveValue("0");
		expect(screen.getByLabelText(/^Notes/)).toHaveValue("");
		expect(screen.getByRole("button", { name: "Save changes" })).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Remove dog" })).toBeInTheDocument();
	});

	it("is a 404 for a removed, missing or someone else's dog (all null)", async () => {
		findOwnerDog.mockResolvedValue(null);
		await expect(EditDogPage(params("gone"))).rejects.toThrow("NOT_FOUND");
		expect(notFound).toHaveBeenCalled();
	});
});
