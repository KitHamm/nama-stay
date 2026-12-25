import type { ContentImage } from "@/lib/content/home";

/** `src` is the 600x800 file for grids, `largeSrc` the 1200x1600 one, which only the lightbox loads. */
export type GalleryPhoto = ContentImage & { name: string; largeSrc: string; caption: string; onHome: boolean };

// `homeSrc` marks the five photos on the home strip, whose small files were there before this page.
type PhotoEntry = { name: string; alt: string; caption: string; homeSrc?: string };

// In page order.
const ENTRIES: readonly PhotoEntry[] = [
	{
		name: "rolled-mats",
		alt: "Soft light across a pale floor, a row of rolled mats. Empty, quiet.",
		caption: "Before class. This is as tidy as it gets.",
		homeSrc: "/images/home/gallery-1.webp",
	},
	{
		name: "beagle-stretch",
		alt: "A beagle mid-stretch, front paws forward, back end high. Side-on, low angle.",
		caption: "Downward Dog, performed by the original rights holder.",
		homeSrc: "/images/home/gallery-2.webp",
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
		homeSrc: "/images/home/gallery-3.webp",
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
		homeSrc: "/images/home/gallery-4.webp",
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
		homeSrc: "/images/home/gallery-5.webp",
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

export const GALLERY_PHOTOS: readonly GalleryPhoto[] = ENTRIES.map(({ name, alt, caption, homeSrc }) => ({
	name,
	alt,
	caption,
	src: homeSrc ?? `/images/gallery/${name}.webp`,
	largeSrc: `/images/gallery/${name}-large.webp`,
	onHome: homeSrc !== undefined,
}));

export const HOME_GALLERY_PHOTOS: readonly GalleryPhoto[] = GALLERY_PHOTOS.filter((photo) => photo.onHome);
