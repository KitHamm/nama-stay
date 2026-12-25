import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminSessionDetail } from "@/lib/dal/admin";

const { findAdminSession } = vi.hoisted(() => ({ findAdminSession: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: async () => undefined }));
vi.mock("@/lib/dal", () => ({ requireAdminPage: vi.fn() }));
vi.mock("@/lib/dal/admin", () => ({ findAdminSession }));
vi.mock("@/app/actions/studio/sessions", () => ({ cancelSession: vi.fn() }));
vi.mock("@/app/actions/studio/bookings", () => ({ cancelBookingAsStudio: vi.fn() }));
vi.mock("@/app/actions/studio/attendance", () => ({ setAttendance: vi.fn() }));

const { default: AdminSessionPage, generateMetadata } = await import("@/app/admin/sessions/[id]/page");

const session = (over: Partial<AdminSessionDetail> = {}): AdminSessionDetail => ({
	id: "s1",
	startsAt: new Date("2030-01-06T15:00:00Z"),
	endsAt: new Date("2030-01-06T16:30:00Z"),
	capacity: 8,
	className: "The Long Lie Down",
	instructorName: "Ravi Menon",
	cancelled: false,
	attendees: [],
	waitlist: [],
	special: { classTypeName: "Senior Dog Gentle Stretch", note: "Snoring is permitted." },
	...over,
});

const props = { params: Promise.resolve({ id: "s1" }) } as unknown as Parameters<typeof AdminSessionPage>[0];
const renderPage = async () => render(await AdminSessionPage(props));

describe("a special's admin session page", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		findAdminSession.mockResolvedValue(session());
	});

	it("is titled by the special, with the Special badge, class and note, and its own times", async () => {
		await renderPage();
		expect(screen.getByRole("heading", { level: 1, name: "The Long Lie Down" })).toBeInTheDocument();
		expect(screen.getByText("Special")).toBeInTheDocument();
		expect(screen.getByText("Senior Dog Gentle Stretch")).toBeInTheDocument();
		expect(screen.getByText("Snoring is permitted.")).toBeInTheDocument();
		expect(screen.getByText(/15:00 to 16:30\. Ravi Menon/)).toBeInTheDocument();
		expect((await generateMetadata(props)).title).toBe("The Long Lie Down");
	});

	it("has no badge on a weekly session", async () => {
		findAdminSession.mockResolvedValue(session({ className: "Doga", special: undefined }));
		await renderPage();
		expect(screen.queryByText("Special")).not.toBeInTheDocument();
		expect(screen.queryByText("Snoring is permitted.")).not.toBeInTheDocument();
	});
});
