import { afterEach, describe, expect, it, vi } from "vitest";
import { sourceCodeUrl, sourceIssuesUrl } from "@/lib/site/source-code";

afterEach(() => vi.unstubAllEnvs());

describe("sourceCodeUrl", () => {
	it("is null when unset", () => {
		vi.stubEnv("SOURCE_CODE_URL", undefined);
		expect(sourceCodeUrl()).toBeNull();
	});
	it.each(["", "   "])("is null when %j", (value) => {
		vi.stubEnv("SOURCE_CODE_URL", value);
		expect(sourceCodeUrl()).toBeNull();
	});
	it.each(["http://github.com/x/y", "ftp://example.com/x", "javascript:alert(1)", "not a url", "github.com/x/y"])(
		"is null for %j (not an https URL)",
		(value) => {
			vi.stubEnv("SOURCE_CODE_URL", value);
			expect(sourceCodeUrl()).toBeNull();
		},
	);
	it("returns an https URL", () => {
		vi.stubEnv("SOURCE_CODE_URL", "https://github.com/x/y");
		expect(sourceCodeUrl()).toBe("https://github.com/x/y");
	});
	it("trims whitespace and drops trailing slashes", () => {
		vi.stubEnv("SOURCE_CODE_URL", "  https://github.com/x/y//  ");
		expect(sourceCodeUrl()).toBe("https://github.com/x/y");
	});
});

describe("sourceIssuesUrl", () => {
	it("is the repository's issues page", () => {
		vi.stubEnv("SOURCE_CODE_URL", "https://github.com/x/y/");
		expect(sourceIssuesUrl()).toBe("https://github.com/x/y/issues");
	});
	it("is null without a source URL", () => {
		vi.stubEnv("SOURCE_CODE_URL", undefined);
		expect(sourceIssuesUrl()).toBeNull();
	});
});
