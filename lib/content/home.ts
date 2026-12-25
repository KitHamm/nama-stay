export type ContentImage = { src: string; alt: string };
export type Testimonial = { quote: string; by: string };

export const HERO_IMAGE: ContentImage = {
	src: "/images/home/hero.webp",
	alt: "A beagle in a deep downward stretch on a sage mat, front paws towards the camera, eyes closed. Morning light, the studio out of focus behind.",
};

export const GALLERY_IMAGES: readonly ContentImage[] = [
	{ src: "/images/home/gallery-1.webp", alt: "Soft light across a pale floor, a row of rolled mats. Empty, quiet." },
	{ src: "/images/home/gallery-2.webp", alt: "A beagle mid-stretch, front paws forward, back end high. Side-on, low angle." },
	{ src: "/images/home/gallery-3.webp", alt: "Close on a dog’s paws and the edge of a sage mat. Shallow focus." },
	{ src: "/images/home/gallery-4.webp", alt: "The studio entrance: a wooden bench, folded blankets, a water bowl." },
	{ src: "/images/home/gallery-5.webp", alt: "An owner and dog resting side by side after class, backs to the camera." },
];

// Invented quotes on a clearly fictional site. No review structured data is emitted for them.
export const TESTIMONIALS: readonly Testimonial[] = [
	{
		quote: "“Biscuit slept through the whole class. I have never seen him so engaged.”",
		by: "Mara E., owner of Biscuit, a beagle",
	},
	{
		quote: "“We came for the stretching. We stayed for the quiet.”",
		by: "Dev P., owner of Moss, a Labrador aged eleven",
	},
];
