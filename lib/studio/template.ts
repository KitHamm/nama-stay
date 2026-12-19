import type { Weekday } from "@/lib/prisma";

/** A class type's content, the same in the template and in every demo session's rows (the Prisma field names). */
export type StudioClassType = {
	slug: string;
	name: string;
	durationMinutes: number;
	capacity: number;
	ownerAttends: boolean;
	blurb: string;
	whoFor: string;
	ownerNote: string;
	imagePath: string;
	imageAlt: string;
};

export type StudioInstructor = { slug: string; name: string; role: string; bio: string; imagePath: string; imageAlt: string };

export type TemplateWeeklySlot = {
	slug: string;
	weekday: Weekday;
	/** Europe/London wall clock, "HH:MM". */
	startTime: string;
	classTypeSlug: string;
	instructorSlug: string;
	/** The fill plan for class-booking: spots left in every session of this slot once the regulars' bookings exist. */
	targetSpotsLeft: number;
};

/** A fictional studio regular. class-booking creates them (rows only, no logins) and books them to the fill plan. */
export type TemplateRegular = { ownerName: string; dog: { name: string; breed: string; notes: string | null } };

/** A dog every new demo session's owner login starts with. The field names are the Dog model's. */
export type TemplateStarterDog = { name: string; breed: string; ageYears: number; notes: string | null; avatar: number };

export type StudioTemplate = {
	classTypes: readonly StudioClassType[];
	instructors: readonly StudioInstructor[];
	weeklySlots: readonly TemplateWeeklySlot[];
	regulars: readonly TemplateRegular[];
	starterDogs: readonly TemplateStarterDog[];
};

/** A template slot with its class type and instructor looked up, ready for generateOccurrences. */
export type ResolvedTemplateSlot = TemplateWeeklySlot & {
	classType: StudioClassType;
	instructor: StudioInstructor;
	durationMinutes: number;
};

// The studio every demo session starts from, and what signed-out visitors see. Copied into the database when a demo
// session is created (lib/studio/clone-template.ts); the seed writes no studio rows.
export const STUDIO_TEMPLATE: StudioTemplate = {
	classTypes: [
		{
			slug: "puppy-flow",
			name: "Puppy Flow",
			durationMinutes: 40,
			capacity: 8,
			ownerAttends: false,
			blurb: "Gentle movement for young dogs. Sit. Settle. Stretch. Nothing is expected of anyone.",
			whoFor: "Puppies from 12 weeks to 12 months, after their second vaccination.",
			ownerNote: "You watch from the edge of the mat.",
			imagePath: "/images/classes/puppy-flow.webp",
			imageAlt: "Two puppies on low sage mats, one mid-stretch, the other asleep. Morning light across a pale wooden floor.",
		},
		{
			slug: "senior-dog-gentle-stretch",
			name: "Senior Dog Gentle Stretch",
			durationMinutes: 45,
			capacity: 6,
			ownerAttends: false,
			blurb: "Slow, supported stretches for dogs who have earned a quieter pace. Thick mats, a warm room, long rests.",
			whoFor: "Dogs aged eight and over, or any dog with stiff hips or joints.",
			ownerNote: "You sit beside the mat, within reach.",
			imagePath: "/images/classes/senior-dog-gentle-stretch.webp",
			imageAlt: "An older grey-muzzled Labrador resting on a thick mat, front paws extended. Warm side light, folded blanket nearby.",
		},
		{
			slug: "anxious-dog-calm-class",
			name: "Anxious Dog Calm Class",
			durationMinutes: 50,
			capacity: 5,
			ownerAttends: false,
			blurb: "A small, dim room. Mats set well apart. No greetings, no hurry. Dogs set the pace and may leave the mat at any time.",
			whoFor: "Dogs who find new places, other dogs or noise difficult.",
			ownerNote: "You stay within sight of your dog throughout.",
			imagePath: "/images/classes/anxious-dog-calm-class.webp",
			imageAlt: "A quiet studio corner with a single mat, soft lamplight, a window blind half drawn. A small terrier lying calmly.",
		},
		{
			slug: "doga",
			name: "Doga",
			durationMinutes: 60,
			capacity: 6,
			ownerAttends: true,
			blurb: "Dog and owner on the mat together. Slow breathing, shared stretches, one shared silence. Your dog will not do the poses. This is expected.",
			whoFor: "Dogs who are relaxed around other dogs, and owners who can sit on the floor.",
			ownerNote: "You join in. Bring a mat or borrow one of ours.",
			imagePath: "/images/classes/doga.webp",
			imageAlt:
				"An owner in a seated forward fold beside a dog in a long downward stretch, two mats side by side. Soft window light.",
		},
	],
	instructors: [
		{
			slug: "imogen-aldous",
			name: "Imogen Aldous",
			role: "Head instructor",
			bio: "Eleven years of hatha yoga and six of canine massage. Has never raised her voice. Her own dog, Pilot, is a fixture by the radiator.",
			imagePath: "/images/instructors/imogen-aldous.webp",
			imageAlt: "A woman in a neutral linen top kneeling on a mat beside a calm spaniel. Natural light, shallow depth of field.",
		},
		{
			slug: "tomas-varga",
			name: "Tomás Varga",
			role: "Puppy specialist",
			bio: "Former kennel manager. Believes a puppy that falls asleep mid-class has understood the lesson.",
			imagePath: "/images/instructors/tomas-varga.webp",
			imageAlt: "A man seated cross-legged on a mat, a sleeping puppy across his knees. Pale wall behind.",
		},
		{
			slug: "ines-okafor-reid",
			name: "Ines Okafor-Reid",
			role: "Calm class lead",
			bio: "Behaviour-led handling. Speaks quietly, moves slowly and has never once been rushed.",
			imagePath: "/images/instructors/ines-okafor-reid.webp",
			imageAlt: "A woman crouched at a low angle, one hand resting near a wary rescue greyhound. Dim, warm light.",
		},
		{
			slug: "ravi-menon",
			name: "Ravi Menon",
			role: "Senior dog instructor",
			bio: "Physiotherapy background. Specialises in hips, hocks and patience.",
			imagePath: "/images/instructors/ravi-menon.webp",
			imageAlt: "A man in a plain sweater supporting the hind legs of an older retriever mid-stretch. Soft daylight.",
		},
	],
	// The design's schedule. targetSpotsLeft: Tue Senior and Wed Calm full, Thu Puppy 1 left and Fri Doga 2 left (as in
	// the design), the rest partly filled.
	weeklySlots: [
		{
			slug: "mon-puppy",
			weekday: "MONDAY",
			startTime: "09:30",
			classTypeSlug: "puppy-flow",
			instructorSlug: "tomas-varga",
			targetSpotsLeft: 3,
		},
		{
			slug: "mon-anxious",
			weekday: "MONDAY",
			startTime: "18:00",
			classTypeSlug: "anxious-dog-calm-class",
			instructorSlug: "ines-okafor-reid",
			targetSpotsLeft: 2,
		},
		{
			slug: "tue-senior",
			weekday: "TUESDAY",
			startTime: "10:00",
			classTypeSlug: "senior-dog-gentle-stretch",
			instructorSlug: "ravi-menon",
			targetSpotsLeft: 0,
		},
		{
			slug: "tue-doga",
			weekday: "TUESDAY",
			startTime: "17:30",
			classTypeSlug: "doga",
			instructorSlug: "imogen-aldous",
			targetSpotsLeft: 3,
		},
		{
			slug: "wed-puppy",
			weekday: "WEDNESDAY",
			startTime: "09:30",
			classTypeSlug: "puppy-flow",
			instructorSlug: "tomas-varga",
			targetSpotsLeft: 4,
		},
		{
			slug: "wed-anxious",
			weekday: "WEDNESDAY",
			startTime: "11:00",
			classTypeSlug: "anxious-dog-calm-class",
			instructorSlug: "ines-okafor-reid",
			targetSpotsLeft: 0,
		},
		{
			slug: "wed-doga",
			weekday: "WEDNESDAY",
			startTime: "18:30",
			classTypeSlug: "doga",
			instructorSlug: "imogen-aldous",
			targetSpotsLeft: 3,
		},
		{
			slug: "thu-senior",
			weekday: "THURSDAY",
			startTime: "10:00",
			classTypeSlug: "senior-dog-gentle-stretch",
			instructorSlug: "ravi-menon",
			targetSpotsLeft: 2,
		},
		{
			slug: "thu-puppy",
			weekday: "THURSDAY",
			startTime: "17:30",
			classTypeSlug: "puppy-flow",
			instructorSlug: "tomas-varga",
			targetSpotsLeft: 1,
		},
		{
			slug: "fri-anxious",
			weekday: "FRIDAY",
			startTime: "09:30",
			classTypeSlug: "anxious-dog-calm-class",
			instructorSlug: "ines-okafor-reid",
			targetSpotsLeft: 3,
		},
		{
			slug: "fri-doga",
			weekday: "FRIDAY",
			startTime: "17:00",
			classTypeSlug: "doga",
			instructorSlug: "imogen-aldous",
			targetSpotsLeft: 2,
		},
		{
			slug: "sat-puppy",
			weekday: "SATURDAY",
			startTime: "09:00",
			classTypeSlug: "puppy-flow",
			instructorSlug: "tomas-varga",
			targetSpotsLeft: 2,
		},
		{
			slug: "sat-doga",
			weekday: "SATURDAY",
			startTime: "10:30",
			classTypeSlug: "doga",
			instructorSlug: "imogen-aldous",
			targetSpotsLeft: 4,
		},
		{
			slug: "sat-senior",
			weekday: "SATURDAY",
			startTime: "12:00",
			classTypeSlug: "senior-dog-gentle-stretch",
			instructorSlug: "ravi-menon",
			targetSpotsLeft: 3,
		},
		{
			slug: "sun-doga",
			weekday: "SUNDAY",
			startTime: "10:00",
			classTypeSlug: "doga",
			instructorSlug: "imogen-aldous",
			targetSpotsLeft: 2,
		},
	],
	// The design's fictional regulars, one dog each. Enough dogs to fill the largest booked count (Thu Puppy, 7 of 8).
	regulars: [
		{ ownerName: "Priya Nair", dog: { name: "Mochi", breed: "Shiba Inu", notes: "Likes the end of the mat." } },
		{ ownerName: "Tom Hale", dog: { name: "Gus", breed: "Labrador", notes: "Stiff back left hip." } },
		{ ownerName: "Ada Brennan", dog: { name: "Pepper", breed: "Whippet", notes: "Prefers a blanket." } },
		{ ownerName: "Jonas Weber", dog: { name: "Otto", breed: "Dachshund", notes: null } },
		{ ownerName: "Sofia Reyes", dog: { name: "Luna", breed: "Cockapoo", notes: "Excited at first, then not." } },
		{ ownerName: "Callum Reid", dog: { name: "Bramble", breed: "Spaniel", notes: null } },
		{ ownerName: "Hana Ito", dog: { name: "Juno", breed: "Greyhound", notes: "Nervous of doors." } },
		{ ownerName: "Eli Moss", dog: { name: "Moss", breed: "Labrador", notes: "Eleven years old." } },
		{ ownerName: "Rosa Lindqvist", dog: { name: "Kiki", breed: "Pug", notes: "Snores." } },
		{ ownerName: "Dev Patel", dog: { name: "Wren", breed: "Collie cross", notes: null } },
		{ ownerName: "Noor Haddad", dog: { name: "Basil", breed: "Terrier", notes: "Needs space at the start." } },
		{ ownerName: "Greta Holm", dog: { name: "Nell", breed: "Lurcher", notes: null } },
	],
	// The design's two dogs for the visitor's owner login, in the order My dogs lists them.
	starterDogs: [
		{
			name: "Biscuit",
			breed: "Beagle",
			ageYears: 6,
			notes: "Prefers the corner mat. Food-motivated, so keep snacks out of sight.",
			avatar: 0,
		},
		{ name: "Juniper", breed: "Border Collie", ageYears: 1, notes: "Keen. Rolls over early and often.", avatar: 3 },
	],
};

/**
 * Each weekly slot joined to its class type and instructor. Throws when a slot names a slug the template doesn't have,
 * so a broken template fails demo creation (and the signed-out view) loudly rather than dropping a class.
 */
export function resolveTemplateSlots(template: StudioTemplate = STUDIO_TEMPLATE): ResolvedTemplateSlot[] {
	return template.weeklySlots.map((slot) => {
		const classType = template.classTypes.find((c) => c.slug === slot.classTypeSlug);
		const instructor = template.instructors.find((i) => i.slug === slot.instructorSlug);
		if (!classType || !instructor)
			throw new Error(`Template slot ${slot.slug} names a class type or instructor that is not in the template`);
		return { ...slot, classType, instructor, durationMinutes: classType.durationMinutes };
	});
}
