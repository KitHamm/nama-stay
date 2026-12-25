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
// The dog's fields are the Dog model's names (the Dog model requires ageYears and avatar).
export type TemplateRegular = {
	ownerName: string;
	dog: { name: string; breed: string; ageYears: number; notes: string | null; avatar: number };
};

/** A dog every new demo session's owner login starts with. The field names are the Dog model's. */
export type TemplateStarterDog = { name: string; breed: string; ageYears: number; notes: string | null; avatar: number };

/** A regular marked absent in the past-week seed. Every other past-week dog is marked present. */
export type TemplateAbsence = { slotSlug: string; ownerName: string };

/** A one-off session every new demo starts with. Its length and capacity are its own, not its class type's. */
export type TemplateSpecial = {
	slug: string;
	title: string;
	note: string | null;
	weekday: Weekday;
	/** Europe/London wall clock, "HH:MM". */
	startTime: string;
	durationMinutes: number;
	capacity: number;
	classTypeSlug: string;
	instructorSlug: string;
	/** Spots left once the regulars' bookings exist, as for a weekly slot. */
	targetSpotsLeft: number;
};

export type StudioTemplate = {
	classTypes: readonly StudioClassType[];
	instructors: readonly StudioInstructor[];
	weeklySlots: readonly TemplateWeeklySlot[];
	specials: readonly TemplateSpecial[];
	regulars: readonly TemplateRegular[];
	starterDogs: readonly TemplateStarterDog[];
	// Regulars marked absent in the past-week seed; every other past-week dog is marked present.
	pastWeekAbsences: readonly TemplateAbsence[];
};

/** A template slot with its class type and instructor looked up, ready for generateOccurrences. */
export type ResolvedTemplateSlot = TemplateWeeklySlot & {
	classType: StudioClassType;
	instructor: StudioInstructor;
	durationMinutes: number;
};

export type ResolvedTemplateSpecial = TemplateSpecial & { classType: StudioClassType; instructor: StudioInstructor };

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
		{ ownerName: "Priya Nair", dog: { name: "Mochi", breed: "Shiba Inu", ageYears: 3, notes: "Likes the end of the mat.", avatar: 1 } },
		{ ownerName: "Tom Hale", dog: { name: "Gus", breed: "Labrador", ageYears: 9, notes: "Stiff back left hip.", avatar: 2 } },
		{ ownerName: "Ada Brennan", dog: { name: "Pepper", breed: "Whippet", ageYears: 5, notes: "Prefers a blanket.", avatar: 5 } },
		{ ownerName: "Jonas Weber", dog: { name: "Otto", breed: "Dachshund", ageYears: 7, notes: null, avatar: 4 } },
		{
			ownerName: "Sofia Reyes",
			dog: { name: "Luna", breed: "Cockapoo", ageYears: 2, notes: "Excited at first, then not.", avatar: 6 },
		},
		{ ownerName: "Callum Reid", dog: { name: "Bramble", breed: "Spaniel", ageYears: 4, notes: null, avatar: 0 } },
		{ ownerName: "Hana Ito", dog: { name: "Juno", breed: "Greyhound", ageYears: 6, notes: "Nervous of doors.", avatar: 3 } },
		{ ownerName: "Eli Moss", dog: { name: "Moss", breed: "Labrador", ageYears: 11, notes: "Eleven years old.", avatar: 2 } },
		{ ownerName: "Rosa Lindqvist", dog: { name: "Kiki", breed: "Pug", ageYears: 8, notes: "Snores.", avatar: 7 } },
		{ ownerName: "Dev Patel", dog: { name: "Wren", breed: "Collie cross", ageYears: 3, notes: null, avatar: 5 } },
		{ ownerName: "Noor Haddad", dog: { name: "Basil", breed: "Terrier", ageYears: 5, notes: "Needs space at the start.", avatar: 1 } },
		{ ownerName: "Greta Holm", dog: { name: "Nell", breed: "Lurcher", ageYears: 4, notes: null, avatar: 6 } },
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
	// Slugs here must differ from the weekly slots': the regulars are booked by slug across both.
	specials: [
		{
			slug: "long-lie-down",
			title: "The Long Lie Down",
			note: "Ninety minutes, of which eighty are spent lying down. Blankets are provided. Snoring is permitted.",
			weekday: "SUNDAY",
			startTime: "15:00",
			durationMinutes: 90,
			capacity: 8,
			classTypeSlug: "senior-dog-gentle-stretch",
			instructorSlug: "ravi-menon",
			targetSpotsLeft: 3,
		},
	],
	// Each regular is one the fill plan books into that slot, so each matches exactly one past-week booking.
	pastWeekAbsences: [
		{ slotSlug: "mon-puppy", ownerName: "Sofia Reyes" },
		{ slotSlug: "tue-senior", ownerName: "Eli Moss" },
		{ slotSlug: "wed-anxious", ownerName: "Hana Ito" },
		{ slotSlug: "fri-doga", ownerName: "Greta Holm" },
	],
};

/**
 * Each weekly slot joined to its class type and instructor. Throws when a slot names a slug the template doesn't have,
 * so a broken template fails demo creation (and the signed-out view) loudly rather than dropping a class.
 */
export function resolveTemplateSlots(template: StudioTemplate = STUDIO_TEMPLATE): ResolvedTemplateSlot[] {
	return template.weeklySlots.map((slot) => {
		const { classType, instructor } = findClassAndInstructor(template, slot);
		return { ...slot, classType, instructor, durationMinutes: classType.durationMinutes };
	});
}

/** Each template special joined to its class type and instructor, as resolveTemplateSlots does for the weekly slots. */
export function resolveTemplateSpecials(template: StudioTemplate = STUDIO_TEMPLATE): ResolvedTemplateSpecial[] {
	return template.specials.map((special) => ({ ...special, ...findClassAndInstructor(template, special) }));
}

function findClassAndInstructor(
	template: StudioTemplate,
	entry: { slug: string; classTypeSlug: string; instructorSlug: string },
): { classType: StudioClassType; instructor: StudioInstructor } {
	const classType = template.classTypes.find((c) => c.slug === entry.classTypeSlug);
	const instructor = template.instructors.find((i) => i.slug === entry.instructorSlug);
	if (!classType || !instructor)
		throw new Error(`Template entry ${entry.slug} names a class type or instructor that is not in the template`);
	return { classType, instructor };
}
