import { describe, expect, it } from "vitest";
import { contactAutoReplyEmail, contactStudioEmail, contactSubject, messageParagraphs } from "@/lib/contact/contact-emails";

describe("messageParagraphs", () => {
	it("splits on LF, CRLF and CR", () => {
		expect(messageParagraphs("a\nb\r\nc\rd")).toEqual(["a", "b", "c", "d"]);
	});
	it("drops blank lines and trims each line", () => {
		expect(messageParagraphs("  one  \n\n   \n two \n")).toEqual(["one", "two"]);
	});
	it("returns nothing for an empty message", () => {
		expect(messageParagraphs("  \n ")).toEqual([]);
	});
});

describe("contactSubject", () => {
	const text = (n: number) => "a".repeat(n);
	it("keeps 47 and 48 characters whole, with no ellipsis", () => {
		expect(contactSubject(text(47))).toBe(`Contact form: ${text(47)}`);
		expect(contactSubject(text(48))).toBe(`Contact form: ${text(48)}`);
	});
	it("cuts 49 characters to 48 and adds an ellipsis", () => {
		expect(contactSubject(text(49))).toBe(`Contact form: ${text(48)}…`);
	});
	it("collapses line breaks into single spaces", () => {
		expect(contactSubject("hello\r\n\r\nthere\nfriend")).toBe("Contact form: hello there friend");
	});
	it("never splits an emoji at the boundary", () => {
		const subject = contactSubject(`${text(47)}🐕 and more`);
		expect(subject).toBe(`Contact form: ${text(47)}🐕…`);
	});
});

describe("contactStudioEmail", () => {
	it("has the subject, intro paragraph, message paragraphs and sign-off", () => {
		expect(contactStudioEmail("First line\n\nSecond line")).toEqual({
			subject: "Contact form: First line Second line",
			paragraphs: ["New message from the contact form.", "First line", "Second line"],
			signOff: "Sent by the Nama-Stay contact form",
		});
	});
});

describe("contactAutoReplyEmail", () => {
	it("greets by name, explains, quotes the message and signs off as the studio", () => {
		expect(contactAutoReplyEmail("Ada", "First line\nSecond line")).toEqual({
			subject: "We got your message",
			paragraphs: [
				"Hello Ada,",
				"Thank you for writing to Nama-Stay. This is an automatic reply to say your message arrived.",
				"A real studio would answer within two working days. This one is fictional, so no one will.",
				"Your message:",
				"First line",
				"Second line",
			],
			signOff: "Nama-Stay (a fictional studio)",
		});
	});
});
