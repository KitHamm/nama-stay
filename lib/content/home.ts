export type ContentImage = { src: string; alt: string };
export type Testimonial = { quote: string; by: string };

export const HERO_IMAGE: ContentImage = {
	src: "/images/home/hero.webp",
	alt: "Soft morning light on a pale wooden floor. A beagle in a long, relaxed downward stretch on a sage mat. Studio window out of focus behind.",
};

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
