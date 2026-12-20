import { describe, expect, it } from "vitest";
import { contactFormSchema, isHoneypotFilled, readContactFormData } from "@/lib/contact/contact-form";

const valid = { name: "Ada", email: "ada@example.com", message: "Hello there, studio." };
const errorsFor = (input: unknown) => {
	const result = contactFormSchema.safeParse(input);
	if (result.success) return null;
	const out: Record<string, string[]> = {};
	for (const issue of result.error.issues) (out[String(issue.path[0])] ??= []).push(issue.message);
	return out;
};

describe("contactFormSchema", () => {
	it("accepts a valid message and trims every field", () => {
		const result = contactFormSchema.safeParse({ name: "  Ada ", email: " ada@example.com ", message: "  Hello there, studio.  " });
		expect(result.success && result.data).toEqual(valid);
	});

	it.each(["", "   ", null])("rejects an empty name %j", (name) => {
		expect(errorsFor({ ...valid, name })?.name).toEqual(["Enter your name."]);
	});
	it.each(["Ada\nLovelace", "Ada\r\nLovelace", "Ada\tLovelace"])("rejects a name with a control character %j", (name) => {
		expect(errorsFor({ ...valid, name })?.name).toEqual(["Your name can't contain line breaks or hidden characters."]);
	});
	it("accepts a name with ordinary spaces", () => {
		expect(errorsFor({ ...valid, name: "Ada King Lovelace" })).toBeNull();
	});
	it("accepts a name of 100 characters and rejects 101", () => {
		expect(errorsFor({ ...valid, name: "a".repeat(100) })).toBeNull();
		expect(errorsFor({ ...valid, name: "a".repeat(101) })?.name).toEqual(["Keep your name under 100 characters."]);
	});

	it.each(["", "not-an-email", "a@", "a b@example.com", null])("rejects the email %j", (email) => {
		expect(errorsFor({ ...valid, email })?.email).toEqual(["Enter an email address in the form name@example.com."]);
	});
	it("rejects an email over 254 characters with one error", () => {
		const email = `${"a".repeat(64)}@${"b".repeat(63)}.${"c".repeat(63)}.${"d".repeat(63)}.com`;
		expect(email.length).toBeGreaterThan(254);
		expect(errorsFor({ ...valid, email })?.email).toEqual(["Enter an email address in the form name@example.com."]);
	});

	it("rejects a message under 10 characters, counted after trimming", () => {
		expect(errorsFor({ ...valid, message: "123456789" })?.message).toEqual(["Write a message of at least 10 characters."]);
		expect(errorsFor({ ...valid, message: "   123456789   " })?.message).toEqual(["Write a message of at least 10 characters."]);
		expect(errorsFor({ ...valid, message: null })?.message).toEqual(["Write a message of at least 10 characters."]);
	});
	it("accepts messages of exactly 10 and 2000 characters and rejects 2001", () => {
		expect(errorsFor({ ...valid, message: "a".repeat(10) })).toBeNull();
		expect(errorsFor({ ...valid, message: "a".repeat(2000) })).toBeNull();
		expect(errorsFor({ ...valid, message: "a".repeat(2001) })?.message).toEqual(["Keep your message under 2000 characters."]);
	});
	it("counts a browser's CRLF line break as one character", () => {
		const message = `${"a".repeat(999)}\r\n${"b".repeat(1000)}`;
		expect(message.length).toBe(2001);
		expect(errorsFor({ ...valid, message })).toBeNull();
	});
	it("keeps line breaks in the message", () => {
		const result = contactFormSchema.safeParse({ ...valid, message: "line one\nline two" });
		expect(result.success && result.data.message).toBe("line one\nline two");
	});
	it("gives one error per field", () => {
		const errors = errorsFor({ name: "", email: "", message: "" });
		expect(Object.values(errors ?? {}).map((list) => list.length)).toEqual([1, 1, 1]);
	});
});

describe("isHoneypotFilled", () => {
	const data = (value?: string) => {
		const form = new FormData();
		if (value !== undefined) form.set("company_website", value);
		return form;
	};
	it("is false when absent, empty or whitespace only", () => {
		expect(isHoneypotFilled(data())).toBe(false);
		expect(isHoneypotFilled(data(""))).toBe(false);
		expect(isHoneypotFilled(data("  \n "))).toBe(false);
	});
	it("is true when anything else is in it", () => {
		expect(isHoneypotFilled(data("http://spam.example"))).toBe(true);
	});
});

describe("readContactFormData", () => {
	it("reads only name, email and message", () => {
		const form = new FormData();
		form.set("name", "Ada");
		form.set("demoSessionId", "other");
		expect(readContactFormData(form)).toEqual({ name: "Ada", email: null, message: null });
	});
});
