import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/image", () => ({ default: ({ alt }: { alt: string }) => <span role="img" aria-label={alt} /> }));

const { default: DemoNoticePage } = await import("@/app/demo-notice/page");
const { default: AccessibilityPage } = await import("@/app/accessibility/page");
const { default: FaqPage } = await import("@/app/faq/page");
const { default: NotFound } = await import("@/app/not-found");
const { default: ErrorPage } = await import("@/app/error");
const { FAQ_ITEMS } = await import("@/lib/content/faq");

afterEach(() => vi.unstubAllEnvs());

describe("Demo notice", () => {
	it("says what is stored, truthfully", () => {
		vi.stubEnv("SOURCE_CODE_URL", undefined);
		render(<DemoNoticePage />);
		expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
		const body = document.body.textContent ?? "";
		expect(body).toMatch(/bcrypt hash/);
		expect(body).toMatch(/keyed hash of the IP address/);
		expect(body).toMatch(/never the address itself/);
		expect(body).toMatch(/15 minutes/);
		expect(body).toMatch(/sandbox data/);
		expect(body).toMatch(/24 hours after/);
		expect(body).toMatch(/No tracking, analytics or advertising cookies/);
		expect(body).toMatch(/No photos/);
		expect(body).toMatch(/do not enter real personal details/);
	});
	it("has no reset button and points to Sign in to start again", () => {
		vi.stubEnv("SOURCE_CODE_URL", undefined);
		render(<DemoNoticePage />);
		expect(screen.queryByRole("button")).not.toBeInTheDocument();
		expect(document.body.textContent).not.toMatch(/reset demo data/i);
		expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/sign-in");
	});
	it("shows the source section only when configured", () => {
		vi.stubEnv("SOURCE_CODE_URL", undefined);
		const { unmount } = render(<DemoNoticePage />);
		expect(screen.queryByRole("heading", { name: "Source code" })).not.toBeInTheDocument();
		unmount();
		vi.stubEnv("SOURCE_CODE_URL", "https://github.com/x/y");
		render(<DemoNoticePage />);
		expect(screen.getByRole("heading", { name: "Source code" })).toBeInTheDocument();
		expect(screen.getByRole("link", { name: "View the source code" })).toHaveAttribute("href", "https://github.com/x/y");
	});
});

describe("Accessibility statement", () => {
	it("targets WCAG 2.2 AA", () => {
		render(<AccessibilityPage />);
		expect(document.body.textContent).toMatch(/WCAG\) 2\.2 at level AA/);
	});
	it("reports problems to the repository issues when the source URL is set", () => {
		vi.stubEnv("SOURCE_CODE_URL", "https://github.com/x/y/");
		render(<AccessibilityPage />);
		expect(screen.getByRole("link", { name: "source code repository" })).toHaveAttribute("href", "https://github.com/x/y/issues");
	});
	it("reports problems via kitmakesthings.com otherwise", () => {
		vi.stubEnv("SOURCE_CODE_URL", undefined);
		render(<AccessibilityPage />);
		expect(screen.getByRole("link", { name: "kitmakesthings.com" })).toHaveAttribute("href", "https://kitmakesthings.com");
		expect(screen.queryByRole("link", { name: "source code repository" })).not.toBeInTheDocument();
	});
});

describe("FAQ", () => {
	it("has eight questions, each a native disclosure", () => {
		render(<FaqPage />);
		expect(FAQ_ITEMS).toHaveLength(8);
		expect(document.querySelectorAll("details")).toHaveLength(8);
	});
	it("answers what happens when a class is full", () => {
		render(<FaqPage />);
		expect(screen.getByText("What if a class is full?")).toBeInTheDocument();
		expect(
			screen.getByText(
				"Join the waitlist. If a spot opens we hold it for your dog for two hours and write to you in the demo inbox. Your dog need not do anything.",
			),
		).toBeInTheDocument();
	});
	it("has no cancel question", () => {
		render(<FaqPage />);
		expect(document.body.textContent ?? "").not.toMatch(/cancel/i);
	});
	it("ends with the Another question card linking to the contact form", () => {
		render(<FaqPage />);
		expect(screen.getByRole("heading", { name: "Another question?" })).toBeInTheDocument();
		expect(screen.getByText("Write to us and we will reply in the demo inbox.")).toBeInTheDocument();
		expect(screen.getByRole("link", { name: "Contact the studio" })).toHaveAttribute("href", "/contact");
	});
	it("links the real-studio answer to the demo notice", () => {
		render(<FaqPage />);
		expect(screen.getByRole("link", { name: "Read the demo notice" })).toHaveAttribute("href", "/demo-notice");
	});
});

describe("404 page", () => {
	it("shows the designed copy and both buttons", () => {
		render(<NotFound />);
		expect(screen.getByRole("heading", { level: 1, name: "This page is not on the mat." })).toBeInTheDocument();
		expect(screen.getByRole("link", { name: "Go to the home page" })).toHaveAttribute("href", "/");
		expect(screen.getByRole("link", { name: "View timetable" })).toHaveAttribute("href", "/timetable");
	});
});

describe("Error page", () => {
	it("shows the copy and never the error's message or digest", () => {
		const error = Object.assign(new Error("secret database failure"), { digest: "digest-9f3" });
		render(<ErrorPage error={error} retry={vi.fn()} />);
		expect(screen.getByRole("heading", { level: 1, name: "Something went wrong on our side." })).toBeInTheDocument();
		const text = document.body.textContent ?? "";
		expect(text).not.toContain("secret database failure");
		expect(text).not.toContain("digest-9f3");
		expect(screen.getByRole("link", { name: "Go to the home page" })).toHaveAttribute("href", "/");
	});
	it("calls retry from Try again", () => {
		const retry = vi.fn();
		render(<ErrorPage error={new Error("x")} retry={retry} />);
		fireEvent.click(screen.getByRole("button", { name: "Try again" }));
		expect(retry).toHaveBeenCalledTimes(1);
	});
});
