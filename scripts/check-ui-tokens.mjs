#!/usr/bin/env node
// UI token check: fails when lines added on this branch bypass the design tokens (project-standards.md §11). Only new
// lines are checked, so existing code never blocks a branch. Run by the PR gate and the workflow gate as a
// STEPS_CHECKS entry in scripts/pr-gate.config.sh:
//
//   "ui tokens|node scripts/check-ui-tokens.mjs --base ${DEV_BRANCH:-dev}"
//
// Flags, in .tsx/.jsx/.ts/.js/.mdx and in CSS files without an @theme block:
//   - colour literals: a string that is a hex colour ("#1a2b3c", fill="#fff"), except as the value of an anchor-like
//     name (href, to, id, htmlFor, name, key, anchor) as a JSX attribute (href="#add", href={"#add"}) or an object
//     property ({ href: "#add" }); hex values in CSS; and rgb(), hsl(), oklch() and friends
//   - inline styles: style={{ ... }}
//   - arbitrary Tailwind values and properties: w-[37px], text-[#333], [mask-type:luminance]
//
// A line that genuinely needs one carries the comment `ui-tokens-allow` (a suppression: the workflow gate only accepts
// it when the approved plan's allowed-changes allows it). Files that must use raw values (OG images, emails) are
// skipped by the default ignore list; add more with UI_TOKENS_IGNORE in pr-gate.config.sh (space-separated globs).
//
// This file is a project-kit template: change behaviour through UI_TOKENS_IGNORE, not by editing it, so
// `project-kit update` keeps it current.

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const DEFAULT_IGNORE = [
	"docs/**",
	"**/__tests__/**",
	"**/*.test.*",
	"**/*.spec.*",
	"**/*.stories.*",
	"**/opengraph-image.*",
	"**/twitter-image.*",
	"**/icon.*",
	"**/apple-icon.*",
	"**/email/**",
	"**/emails/**",
	"**/generated/**",
	// Config that has to hold raw values: the web app manifest's theme colours, the Tailwind 3 theme (Expo and
	// Electron keep their tokens there), and Expo's app config (splash and icon backgrounds).
	"**/manifest.*",
	"**/tailwind.config.*",
	"**/app.config.*",
];
const CODE = /\.(tsx|jsx|ts|js|mjs|mdx)$/;
const CSS = /\.css$/;
const RULES = [
	// In code, only a string literal that is nothing but a hex colour, so "Booking #1234" and href="#add" pass.
	{
		name: "colour literal",
		re: /(?<!\b(?:href|to|id|htmlFor|name|key|anchor)=\{?|(?:^|[{,])\s*["']?(?:href|to|id|htmlFor|name|key|anchor)["']?\s*:\s*)(["'`])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\1/,
		code: true,
	},
	// In CSS, a hex value anywhere outside the @theme file.
	{ name: "colour literal", re: /(?:^|[\s(:,])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b(?![-\w])/, css: true },
	{ name: "colour function", re: /\b(?:rgba?|hsla?|oklch|oklab|lch|lab|hwb|color)\(\s*[\d.]/ },
	{ name: "inline style", re: /\bstyle=\{\{/, code: true },
	{ name: "arbitrary Tailwind value", re: /(?:^|[\s"'`:])!?-?[a-z][a-z0-9-]*-\[[^\]\s]+\](?!:)/, code: true },
	{ name: "arbitrary Tailwind property", re: /(?:^|[\s"'`])\[[a-z][a-z-]*:[^\]\s]+\](?!:)/, code: true },
];

// Removes comments outside string literals, so accept="image/*" or "https://..." stay intact. A backslash outside a
// string escapes the next character (regex literals like /\//). "//" starts a comment only at the start of the line or
// after whitespace or ; { } ) , (never after ":", so "See https://example.com" in JSX text is kept). CSS has only /* */.
function stripComments(line, css) {
	let out = "";
	let quote = null;
	for (let i = 0; i < line.length; i++) {
		const c = line[i];
		if (quote) {
			out += c;
			if (c === "\\") out += line[++i] ?? "";
			else if (c === quote) quote = null;
			continue;
		}
		if (c === "\\") {
			out += c + (line[++i] ?? "");
		} else if (c === '"' || c === "'" || (c === "`" && !css)) {
			quote = c;
			out += c;
		} else if (!css && c === "/" && line[i + 1] === "/" && (i === 0 || /[\s;{}),]/.test(line[i - 1]))) {
			break;
		} else if (c === "/" && line[i + 1] === "*") {
			const end = line.indexOf("*/", i + 2);
			if (end < 0) break;
			i = end + 1;
		} else out += c;
	}
	return out;
}

// A line inside a multi-line /* */ comment, which stripComments can't see on its own: any line starting with "*".
// Deliberately simple. This is a line-based safety net, not a parser: a rare CSS rule that starts with the universal
// selector (* { ... }) goes unchecked rather than risk failing the gate on comment text like "* default: #fff". The
// UI reviewer covers design consistency. Lines that start with // or a complete /* ... */ go through stripComments.
function isCommentContinuation(line) {
	return /^\s*\*/.test(line);
}

function git(args) {
	return execFileSync("git", ["-c", "core.quotePath=false", ...args], {
		encoding: "utf8",
		maxBuffer: 256 * 1024 * 1024,
		stdio: ["ignore", "pipe", "pipe"],
	});
}

function globToRegExp(glob) {
	let re = "";
	for (let i = 0; i < glob.length; i++) {
		const c = glob[i];
		if (c === "*" && glob[i + 1] === "*") {
			i++;
			if (glob[i + 1] === "/") {
				i++;
				re += "(?:.*/)?";
			} else re += ".*";
		} else if (c === "*") re += "[^/]*";
		else if (c === "?") re += "[^/]";
		else re += c.replace(/[.+^${}()|[\]\\]/g, "\\$&");
	}
	return new RegExp(`^${re}$`);
}

function mergeBase(dev) {
	for (const ref of [`origin/${dev}`, dev]) {
		try {
			return git(["merge-base", "HEAD", ref]).trim();
		} catch {
			// try the next
		}
	}
	return null;
}

const args = process.argv.slice(2);
const baseArg = args.indexOf("--base");
const dev = (baseArg >= 0 && args[baseArg + 1]) || "dev";
const base = mergeBase(dev);
if (!base) {
	console.log(`ui tokens: no ${dev} or origin/${dev} to compare with; nothing checked`);
	process.exit(0);
}

const ignore = [...DEFAULT_IGNORE, ...(process.env.UI_TOKENS_IGNORE ?? "").split(/\s+/).filter(Boolean)].map(globToRegExp);
const themeFiles = new Map();
const hasTheme = (file) => {
	if (!themeFiles.has(file)) {
		try {
			themeFiles.set(file, /@theme\b/.test(readFileSync(file, "utf8")));
		} catch {
			themeFiles.set(file, false);
		}
	}
	return themeFiles.get(file);
};

const problems = [];
let checked = 0;
let file = null;
let line = 0;
for (const text of git(["diff", "-U0", "--no-color", "--no-ext-diff", base, "HEAD"]).split("\n")) {
	if (text.startsWith("+++ ")) {
		file = text === "+++ /dev/null" ? null : text.slice(6);
		if (file && (ignore.some((re) => re.test(file)) || !(CODE.test(file) || (CSS.test(file) && !hasTheme(file))))) file = null;
		continue;
	}
	const hunk = /^@@ -\S+ \+(\d+)/.exec(text);
	if (hunk) {
		line = Number(hunk[1]);
		continue;
	}
	if (!file || !text.startsWith("+")) continue;
	const added = text.slice(1);
	const at = line++;
	if (added.includes("ui-tokens-allow") || isCommentContinuation(added)) continue;
	checked++;
	// Comments ("x = 1 // see #274", "{/* note */}") aren't styling; strings that contain // or /* are.
	const content = stripComments(added, CSS.test(file));
	for (const rule of RULES) {
		if (rule.code && !CODE.test(file)) continue;
		if (rule.css && !CSS.test(file)) continue;
		if (rule.re.test(content)) problems.push(`${file}:${at}  ${rule.name}: ${added.trim().slice(0, 120)}`);
	}
}

if (problems.length) {
	console.log(`ui tokens: ${problems.length} problem(s) in lines added since ${dev}. Use the @theme tokens and the`);
	console.log("Tailwind scale (project-standards.md §11); a line that really needs a raw value gets `ui-tokens-allow`.\n");
	for (const p of problems) console.log(`  ${p}`);
	process.exit(1);
}
console.log(`ui tokens: ${checked} added line(s) checked since ${dev}, no problems`);
