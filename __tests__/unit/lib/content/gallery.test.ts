// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { GALLERY_PHOTOS, HOME_GALLERY_PHOTOS } from "@/lib/content/gallery";

// The description's table, in page order. A `home` number marks one of the five that were on the home strip already.
const TABLE: { name: string; alt: string; caption: string; home?: number }[] = [
	{
		name: "rolled-mats",
		alt: "Soft light across a pale floor, a row of rolled mats. Empty, quiet.",
		caption: "Before class. This is as tidy as it gets.",
		home: 1,
	},
	{
		name: "beagle-stretch",
		alt: "A beagle mid-stretch, front paws forward, back end high. Side-on, low angle.",
		caption: "Downward Dog, performed by the original rights holder.",
		home: 2,
	},
	{
		name: "dachshund-mat",
		alt: "A long-haired dachshund lying full length on a sage mat, seen from the side.",
		caption: "Full extension. It did not take long.",
	},
	{
		name: "paws",
		alt: "Close on a dog’s paws and the edge of a sage mat. Shallow focus.",
		caption: "Good placement. We said nothing, so as not to spoil it.",
		home: 3,
	},
	{
		name: "greyhound-blanket",
		alt: "A greyhound asleep under a folded oatmeal blanket, only its nose and one ear showing.",
		caption: "Advanced student. Please do not applaud.",
	},
	{
		name: "entrance",
		alt: "The studio entrance: a wooden bench, folded blankets, a water bowl.",
		caption: "The entrance. Shoes off. Paws as they are.",
		home: 4,
	},
	{
		name: "terrier-facing-wall",
		alt: "A small terrier sitting on a mat with its back to the camera, facing a plain wall.",
		caption: "He prefers to work alone.",
	},
	{
		name: "water-bowls",
		alt: "Three ceramic water bowls in a row on the wooden floor, one with a small splash beside it.",
		caption: "Refreshments.",
	},
	{
		name: "owner-and-dog",
		alt: "An owner and dog resting side by side after class, backs to the camera.",
		caption: "After class. Neither has mentioned it since.",
		home: 5,
	},
	{
		name: "two-dogs-one-mat",
		alt: "A Labrador and a small spaniel lying close together on one sage mat, an empty mat beside them.",
		caption: "A second mat was available.",
	},
	{
		name: "poodle-upright",
		alt: "A standard poodle sitting very upright on a mat, eyes half closed, in window light.",
		caption: "Has completed the course. Attends anyway.",
	},
	{
		name: "empty-studio",
		alt: "The empty studio at dusk, one mat left on the floor and a tennis ball beside it.",
		caption: "Closing time. The ball has not been claimed.",
	},
];

/** The pixel size from a webp file's header (the three container layouts: VP8, VP8L and VP8X). */
function webpSize(src: string) {
	const file = readFileSync(join(process.cwd(), "public", src));
	expect(file.toString("ascii", 0, 4), src).toBe("RIFF");
	expect(file.toString("ascii", 8, 12), src).toBe("WEBP");
	const chunk = file.toString("ascii", 12, 16);
	if (chunk === "VP8 ") return { width: file.readUInt16LE(26) & 0x3fff, height: file.readUInt16LE(28) & 0x3fff };
	if (chunk === "VP8L") {
		const bits = file.readUInt32LE(21);
		return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
	}
	expect(chunk, src).toBe("VP8X");
	return { width: file.readUIntLE(24, 3) + 1, height: file.readUIntLE(27, 3) + 1 };
}

describe("gallery content", () => {
	it("holds the twelve photos in the description's order, with its names, alt text and captions", () => {
		expect(GALLERY_PHOTOS.map(({ name, alt, caption }) => ({ name, alt, caption }))).toEqual(
			TABLE.map(({ name, alt, caption }) => ({ name, alt, caption })),
		);
	});

	it("gives every photo a unique name and files", () => {
		for (const key of ["name", "src", "largeSrc"] as const) {
			expect(new Set(GALLERY_PHOTOS.map((photo) => photo[key])).size, key).toBe(12);
		}
	});

	it("keeps the original five files for the home photos, and names every large file after its photo", () => {
		GALLERY_PHOTOS.forEach((photo, i) => {
			const { name, home } = TABLE[i];
			expect(photo.src).toBe(home ? `/images/home/gallery-${home}.webp` : `/images/gallery/${name}.webp`);
			expect(photo.largeSrc).toBe(`/images/gallery/${name}-large.webp`);
		});
	});

	it.each(GALLERY_PHOTOS.map((photo) => [photo.name, photo] as const))(
		"ships %s as a 600x800 grid file and a 1200x1600 large one",
		(_name, photo) => {
			expect(webpSize(photo.src)).toEqual({ width: 600, height: 800 });
			expect(webpSize(photo.largeSrc)).toEqual({ width: 1200, height: 1600 });
		},
	);

	it("gives the home strip the original five, in their original order", () => {
		expect(HOME_GALLERY_PHOTOS.map((photo) => photo.src)).toEqual([1, 2, 3, 4, 5].map((n) => `/images/home/gallery-${n}.webp`));
		expect(HOME_GALLERY_PHOTOS.map((photo) => photo.alt)).toEqual(TABLE.filter((row) => row.home).map((row) => row.alt));
	});
});
