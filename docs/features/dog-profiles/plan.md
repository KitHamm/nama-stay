# Dog profiles: plan

## Approach

Dogs are a new `Dog` model scoped like everything else: a required `demoSessionId` and an optional `ownerUserId` (empty
for class-booking's studio regulars, who have `ownerName` instead). Every owner read and write filters by the session's
`demoSessionId`, `ownerUserId = session.user.id` and `removedAt: null`, so a dog from another demo or owner behaves
exactly like a missing one. Reads live in a new `lib/dal/dogs.ts`. Writes are three Server Actions in
`app/actions/dogs.ts`. The ownership check is in the write itself (`update`/`delete` with the scope in `where`, mapping
Prisma's P2025 to "no longer on your account"). The 10-dog cap is checked under a per-owner advisory transaction lock,
the same pattern `lib/auth/login-throttle.ts` uses, so two quick submits can't both pass it.

`/dogs` becomes an owner path in `requiredRole` (proxy and safe `next` paths), and every dogs page gates with
`requireOwnerPage`, so the signed-out and admin behaviour matches `/account`. Starter dogs live in `STUDIO_TEMPLATE` and
are created in the demo-creation transaction, after the studio clone.

Flashes ("Biscuit has been added.") survive the action's `redirect("/dogs")` in a short-lived cookie. Next forwards
cookies an action sets to the redirected page's render, so the list page reads it on the server. A small client
component deletes it once it is shown, so a refresh doesn't repeat it. The text goes to a live region in
`app/dogs/layout.tsx`. That is the timetable's pattern, which this plan moves into a shared `components/LiveStatus.tsx`.

The form is one client component, `DogForm`, for add and edit. Its inputs are controlled, so typed values survive every
failure, as `SignInForm` keeps its email. Remove goes through the same `useActionState`, so one alert area shows any
failure. The UI kit gains what the design needs and nothing per-screen: `danger` and `danger-quiet` button variants,
`TextArea`, `ConfirmDialog` (native `<dialog>`, a bottom sheet below `sm`), `DogAvatar` (shared, because class-booking
will show it too), two icons and an `action` slot on `PageHeader`.

## Changes at a glance

- Data model: new `Dog` model with back-relations on `DemoSession` and `User`; migration `dog_profiles`.
  `docs/data-model.md` gains a Dog section.
- Dependencies: none
- Routes, actions and components:
    - new routes: `app/dogs/layout.tsx`, `app/dogs/page.tsx`, `app/dogs/error.tsx`, `app/dogs/new/page.tsx`,
      `app/dogs/[id]/edit/page.tsx`
    - new route components: `app/dogs/_components/DogCard.tsx`, `DogFlash.tsx`, `DogCapNote.tsx`, `DogFormPage.tsx`,
      `DogForm.tsx`, `AvatarPicker.tsx`
    - new actions: `app/actions/dogs.ts` (`createDog`, `updateDog`, `removeDog`)
    - new lib: `lib/dal/dogs.ts`, `lib/dogs/dog-rules.ts`, `lib/dogs/dog-form.ts`, `lib/dogs/flash.ts`,
      `lib/site/unsaved-changes.ts` (round 1: the unsaved-changes guard, steps 11 and 12)
    - new shared components: `components/DogAvatar.tsx`, `components/LiveStatus.tsx`, `components/ui/TextArea.tsx`,
      `components/ui/ConfirmDialog.tsx`
    - changed: `prisma/schema.prisma`, `lib/studio/template.ts`, `lib/studio/clone-template.ts`,
      `lib/demo/create-demo-session.ts`, `lib/auth/landing.ts`, `lib/site/navigation.ts`, `app/globals.css`,
      `components/ui/button-classes.ts`, `components/ui/icons.tsx`, `components/ui/PageHeader.tsx`,
      `app/timetable/_components/TimetableStatus.tsx` (now re-exports the shared live region), `docs/data-model.md`
- Exceptions to the gate: none

## Build order

### 1. Dog model and migration

Files: `prisma/schema.prisma` (change), `prisma/migrations/<timestamp>_dog_profiles/migration.sql` (new, generated),
`docs/data-model.md` (change)

Add this model at the end of `prisma/schema.prisma`:

```prisma
// A dog. A visitor's owner login manages its own dogs (dog-profiles). class-booking's studio regulars have no login, so
// their dogs have no ownerUserId and carry the owner's name in ownerName instead.
model Dog {
  id            String      @id @default(cuid())
  demoSessionId String
  demoSession   DemoSession @relation(fields: [demoSessionId], references: [id], onDelete: Cascade)
  // The owner's login. Null for a studio regular's dog.
  ownerUserId   String?
  ownerUser     User?       @relation(fields: [ownerUserId], references: [id], onDelete: Cascade)
  // A studio regular's name. Null when the owner has a login (the login's name is used).
  ownerName     String?
  name          String
  breed         String
  // Whole years, 0 to 30. 0 means under one year.
  ageYears      Int
  notes         String?
  // Which of the 8 illustrated avatars (components/DogAvatar.tsx), 0 to 7. There is no photo upload.
  avatar        Int
  // Set instead of deleting when bookings reference the dog (class-booking), so past bookings keep pointing at it.
  // Every owner read and write skips removed dogs. A dog with no bookings is deleted outright, which keeps the table
  // bounded by the 10-dog cap plus dogs with bookings.
  removedAt     DateTime?
  createdAt     DateTime    @default(now())
  updatedAt     DateTime    @updatedAt

  // The owner's list, oldest first. Its leading column also serves as the demoSessionId index.
  @@index([demoSessionId, ownerUserId, createdAt])
  // For the cascade when a login is deleted.
  @@index([ownerUserId])
}
```

Add `dogs Dog[]` to `DemoSession` (after `classSessions`) and to `User` (after `updatedAt`). Format with
`npx prisma format`. Start the databases (`docker compose --env-file .env.local up -d`) and create the migration with
`npm run migrate -- --name dog_profiles`.

In `docs/data-model.md`, add a section after "The studio", before "Expiry":

```markdown
### Dogs

- **`Dog`**: name, breed, age in whole years (0 is under one year), optional notes, an avatar (0 to 7, one of the
  illustrated set; there is no photo upload) and `removedAt`. It belongs to a demo session and either to the owner login
  (`ownerUserId`) or, for class-booking's studio regulars who have no login, to a named owner (`ownerName`).
- An owner has at most 10 live (not removed) dogs. The cap is checked in the same transaction as the insert, under a
  per-owner lock.
- Removing a dog deletes it, unless bookings reference it (class-booking): then `removedAt` is set and every owner read
  and write skips it.
- Every new demo session's owner starts with two dogs from `STUDIO_TEMPLATE.starterDogs`, created in the demo-creation
  transaction.
- Reads and writes go through `lib/dal/dogs.ts` and `app/actions/dogs.ts`, always filtered by the session's
  `demoSessionId` and `ownerUserId`.
```

Done when: the migration applies, `npx prisma generate` produces `prisma.dog`, and `npm run checks` passes.

### 2. Dog rules, form schema and flash

Files: `lib/dogs/dog-rules.ts` (new), `lib/dogs/dog-form.ts` (new), `lib/dogs/flash.ts` (new)

All three are pure: no `server-only`, no Prisma, no DAL. Client components import from them.

`lib/dogs/dog-rules.ts` has no imports:

```ts
// The dog limits and user-facing strings, in one place so the form, the actions and the pages say the same thing.

export const MAX_DOGS = 10;
export const DOG_NAME_MAX = 30;
export const DOG_BREED_MAX = 60;
export const DOG_NOTES_MAX = 500;
export const DOG_AGE_MAX = 30;
export const AVATAR_COUNT = 8;

export const DOG_CAP_MESSAGE = `You can have up to ${MAX_DOGS} dogs. Remove one to add another.`;
export const DOG_CAP_NOTE = `You have ${MAX_DOGS} dogs, the most one account can hold. Remove one to add another.`;
export const DOG_GONE_MESSAGE = "This dog is no longer on your account.";
export const DOG_SAVE_FAILED_MESSAGE = "We could not save your dog. Try again in a moment.";
export const DOG_FORM_INVALID_MESSAGE = "Fix the problems with this form.";

/** "6 years", "1 year", or "under 1 year" for 0. */
export function formatDogAge(ageYears: number): string {
	if (ageYears === 0) return "under 1 year";
	return `${ageYears} ${ageYears === 1 ? "year" : "years"}`;
}
```

`lib/dogs/dog-form.ts`. It follows `lib/auth/sign-in-form.ts`: `abort: true` keeps the first message per field, because
`errForm` keeps one per field.

```ts
import { z } from "zod";
import type { ActionFormResponse } from "@kithamm/action-response";
import { AVATAR_COUNT, DOG_AGE_MAX, DOG_BREED_MAX, DOG_NAME_MAX, DOG_NOTES_MAX } from "@/lib/dogs/dog-rules";

const NAME_REQUIRED = "Enter your dog's name.";
const BREED_REQUIRED = "Enter a breed. 'Not sure' is fine.";
const AGE_REQUIRED = "Enter an age. Use 0 for under one year.";
const AGE_RANGE = `Enter a whole number from 0 to ${DOG_AGE_MAX}.`;
// Only a tampered request can send another value: the picker always has one selected.
const AVATAR_INVALID = "Pick one of the avatars.";

// Every field is trimmed, so whitespace only counts as empty. Age is checked as digits before it becomes a number, so
// "", "two", "1.5", "-1" and "1e1" are all rejected (Number("") would be 0).
export const dogFormSchema = z.object({
	name: z
		.string({ error: NAME_REQUIRED })
		.trim()
		.min(1, { error: NAME_REQUIRED, abort: true })
		.max(DOG_NAME_MAX, { error: `Use ${DOG_NAME_MAX} characters or fewer.` }),
	breed: z
		.string({ error: BREED_REQUIRED })
		.trim()
		.min(1, { error: BREED_REQUIRED, abort: true })
		.max(DOG_BREED_MAX, { error: `Use ${DOG_BREED_MAX} characters or fewer.` }),
	ageYears: z
		.string({ error: AGE_REQUIRED })
		.trim()
		.min(1, { error: AGE_REQUIRED, abort: true })
		.regex(/^\d{1,2}$/, { error: AGE_RANGE, abort: true })
		.transform(Number)
		.pipe(z.number().max(DOG_AGE_MAX, { error: AGE_RANGE })),
	notes: z
		.string({ error: `Use ${DOG_NOTES_MAX} characters or fewer.` })
		.trim()
		.max(DOG_NOTES_MAX, { error: `Use ${DOG_NOTES_MAX} characters or fewer.` })
		.transform((notes) => (notes === "" ? null : notes)),
	avatar: z
		.string({ error: AVATAR_INVALID })
		.regex(new RegExp(`^[0-${AVATAR_COUNT - 1}]$`), { error: AVATAR_INVALID })
		.transform(Number),
});

export type DogFormResponse = ActionFormResponse<typeof dogFormSchema.shape>;

/** The form's raw values. Notes is optional, so a missing field is empty rather than an error. */
export function readDogFormData(formData: FormData) {
	return {
		name: formData.get("name"),
		breed: formData.get("breed"),
		ageYears: formData.get("ageYears"),
		notes: formData.get("notes") ?? "",
		avatar: formData.get("avatar"),
	};
}
```

The parsed output (`{ name, breed, ageYears: number, notes: string | null, avatar: number }`) is exactly the Prisma
`Dog` data, so the actions spread it straight in.

`lib/dogs/flash.ts`. It has no Zod on purpose, because `DogFlash` (client) imports the cookie name from it:

```ts
import { DOG_NAME_MAX } from "@/lib/dogs/dog-rules";

// The "Biscuit has been added." flash after a dog action redirects to My dogs. It rides in a cookie, which Next forwards
// to the redirected page's render. DogFlash deletes it once shown.
export const DOG_FLASH_COOKIE = "dog-flash";
export const DOG_FLASH_PATH = "/dogs";
export const DOG_FLASH_MAX_AGE_SECONDS = 60;

export type DogFlashKind = "added" | "updated" | "removed";

function isFlashKind(value: unknown): value is DogFlashKind {
	return value === "added" || value === "updated" || value === "removed";
}

export function encodeDogFlash(kind: DogFlashKind, name: string): string {
	return JSON.stringify({ kind, name });
}

/** The flash text for a cookie value, or null when there is none or it isn't one the dog actions wrote. */
export function dogFlashMessage(value: string | undefined): string | null {
	if (!value) return null;
	let parsed: unknown;
	try {
		parsed = JSON.parse(value);
	} catch {
		return null;
	}
	if (typeof parsed !== "object" || parsed === null || !("kind" in parsed) || !("name" in parsed)) return null;
	const { kind, name } = parsed;
	if (!isFlashKind(kind) || typeof name !== "string" || name.length === 0 || name.length > DOG_NAME_MAX) return null;
	return `${name} has been ${kind}.`;
}
```

Done when: `npm run checks` passes.

### 3. Starter dogs in every new demo

Files: `lib/studio/template.ts` (change), `lib/studio/clone-template.ts` (change), `lib/demo/create-demo-session.ts`
(change)

In `lib/studio/template.ts`, after `TemplateRegular`, add:

```ts
/** A dog every new demo session's owner login starts with. The field names are the Dog model's. */
export type TemplateStarterDog = { name: string; breed: string; ageYears: number; notes: string | null; avatar: number };
```

Add `starterDogs: readonly TemplateStarterDog[];` to `StudioTemplate` after `regulars`. In `STUDIO_TEMPLATE`, after
`regulars`, add:

```ts
	// The design's two dogs for the visitor's owner login, in the order My dogs lists them.
	starterDogs: [
		{ name: "Biscuit", breed: "Beagle", ageYears: 6, notes: "Prefers the corner mat. Food-motivated, so keep snacks out of sight.", avatar: 0 },
		{ name: "Juniper", breed: "Border Collie", ageYears: 1, notes: "Keen. Rolls over early and often.", avatar: 3 },
	],
```

In `lib/studio/clone-template.ts`, add below `cloneStudioTemplate`. Leave `cloneStudioTemplate` and its signature
unchanged:

```ts
type DogDb = Pick<typeof prisma, "dog">;

/**
 * Gives the demo session's owner login the template's starter dogs. Runs in createDemoSession's transaction, after the
 * studio clone. Each gets a createdAt a millisecond after the one before, so the oldest-first list keeps the template order.
 */
export async function createStarterDogs(db: DogDb, demoSessionId: string, ownerUserId: string, now: Date): Promise<void> {
	await db.dog.createMany({
		data: STUDIO_TEMPLATE.starterDogs.map((dog, index) => ({
			...dog,
			demoSessionId,
			ownerUserId,
			createdAt: new Date(now.getTime() + index),
		})),
	});
}
```

In `lib/demo/create-demo-session.ts`:

- import `createStarterDogs` alongside `cloneStudioTemplate`
- change the `demoSession.create` select to
  `select: { id: true, users: { where: { role: "OWNER" }, select: { id: true } } }`
- after `await cloneStudioTemplate(tx, demoSession.id, now);` add:

```ts
		const ownerUserId = demoSession.users[0]?.id;
		// Created two lines up, so this can't happen; throwing rolls the whole demo back rather than leave it without dogs.
		if (!ownerUserId) throw new Error("Demo session was created without its owner login");
		await createStarterDogs(tx, demoSession.id, ownerUserId, now);
```

Update the function's doc comment: "Its studio is copied from the template, and its owner given the starter dogs, in the
same transaction."

Done when: `npm run checks` passes. After `npm run dev` and creating a demo on `/sign-in`, `npx prisma studio` (or psql)
shows two Dog rows for that demo's owner.

### 4. Owner-only paths and the dogs DAL

Files: `lib/auth/landing.ts` (change), `lib/dal/dogs.ts` (new)

In `lib/auth/landing.ts`, change the OWNER line of `requiredRole` to:

```ts
	if (/^\/(account|dogs)(\/|$)/.test(pathname)) return "OWNER";
```

The proxy then sends a signed-out visitor on any `/dogs` path to sign-in with the exact path as `next`, and
`safeNextPath` refuses `/dogs` paths for an admin.

`lib/dal/dogs.ts`:

```ts
import "server-only";
import { isDalError, requireOwner } from "@/lib/dal";
import { prisma } from "@/lib/prisma";

export type OwnerDog = { id: string; name: string; breed: string; ageYears: number; notes: string | null; avatar: number };

const OWNER_DOG_SELECT = { id: true, name: true, breed: true, ageYears: true, notes: true, avatar: true } as const;

// The signed-in owner's live dogs, from the session and never from input. Pages gate with requireOwnerPage before calling
// these, so a missing owner here is a bug: fail closed by throwing (the error boundary shows it).
async function ownerScope() {
	const session = await requireOwner();
	if (isDalError(session)) throw new Error("Dog reads need a signed-in owner");
	return { demoSessionId: session.user.demoSessionId, ownerUserId: session.user.id, removedAt: null };
}

/** The owner's live dogs, oldest first. */
export async function listOwnerDogs(): Promise<OwnerDog[]> {
	const where = await ownerScope();
	return prisma.dog.findMany({ where, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: OWNER_DOG_SELECT });
}

export async function countOwnerDogs(): Promise<number> {
	const where = await ownerScope();
	return prisma.dog.count({ where });
}

/** One of the owner's live dogs, or null when it is removed, missing or not theirs (all look the same). */
export async function findOwnerDog(id: string): Promise<OwnerDog | null> {
	const where = await ownerScope();
	return prisma.dog.findFirst({ where: { ...where, id }, select: OWNER_DOG_SELECT });
}
```

Done when: `npm run checks` passes.

### 5. Dog server actions

Files: `app/actions/dogs.ts` (new)

Follow the action shape in standards §6. Write the file exactly like this:

```ts
"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { err, errForm, type ActionResponse } from "@kithamm/action-response";
import { createLogger } from "@kithamm/logger";
import { isDalError, requireOwner } from "@/lib/dal";
import { dogFormSchema, readDogFormData, type DogFormResponse } from "@/lib/dogs/dog-form";
import { DOG_CAP_MESSAGE, DOG_FORM_INVALID_MESSAGE, DOG_GONE_MESSAGE, DOG_SAVE_FAILED_MESSAGE, MAX_DOGS } from "@/lib/dogs/dog-rules";
import { DOG_FLASH_COOKIE, DOG_FLASH_MAX_AGE_SECONDS, DOG_FLASH_PATH, encodeDogFlash, type DogFlashKind } from "@/lib/dogs/flash";
import { isPrismaError, prisma } from "@/lib/prisma";
import { toError } from "@/lib/to-error";

const log = createLogger("dogActions");

// Never log a dog's name, breed or notes (free text a visitor types): ids only.

const DOGS_PATH = "/dogs";
// cuids are 25 characters. Anything else can't be a dog id, so it gets the same answer as a missing dog.
const MAX_DOG_ID_LENGTH = 64;

function isDogId(value: unknown): value is string {
	return typeof value === "string" && value.length > 0 && value.length <= MAX_DOG_ID_LENGTH;
}

/** Sets the flash for My dogs and goes there. Called only after a successful write, outside any try/catch. */
async function flashAndRedirect(kind: DogFlashKind, name: string): Promise<never> {
	(await cookies()).set(DOG_FLASH_COOKIE, encodeDogFlash(kind, name), {
		path: DOG_FLASH_PATH,
		maxAge: DOG_FLASH_MAX_AGE_SECONDS,
		sameSite: "lax",
		secure: process.env.NODE_ENV === "production",
		// Not httpOnly on purpose: DogFlash deletes it in the browser once shown, so a refresh doesn't repeat it. It holds
		// only a name this owner typed.
		httpOnly: false,
	});
	revalidatePath(DOGS_PATH);
	redirect(DOGS_PATH);
}

export async function createDog(_prev: DogFormResponse | undefined, formData: FormData): Promise<DogFormResponse> {
	const session = await requireOwner();
	if (isDalError(session)) return session;
	const { demoSessionId, id: ownerUserId } = session.user;

	const parsed = dogFormSchema.safeParse(readDogFormData(formData));
	if (!parsed.success) {
		log.warn("Rejected dog, invalid fields", { userId: ownerUserId });
		return errForm(DOG_FORM_INVALID_MESSAGE, parsed.error, "VALIDATION");
	}

	let dogId: string | null;
	try {
		dogId = await prisma.$transaction(async (tx) => {
			// One owner's adds run one at a time, so the count and the insert can't interleave (standards §5): two quick
			// submits at 9 dogs end with 10. The lock is released when the transaction ends.
			await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`dogs:${ownerUserId}`}))`;
			const live = await tx.dog.count({ where: { demoSessionId, ownerUserId, removedAt: null } });
			if (live >= MAX_DOGS) return null;
			const dog = await tx.dog.create({ data: { ...parsed.data, demoSessionId, ownerUserId }, select: { id: true } });
			return dog.id;
		});
	} catch (error) {
		log.error("Failed to add a dog", { userId: ownerUserId }, toError(error));
		return err(DOG_SAVE_FAILED_MESSAGE, "SERVER");
	}
	if (!dogId) {
		log.warn("Refused dog, owner at the cap", { userId: ownerUserId });
		return err(DOG_CAP_MESSAGE, "CONFLICT");
	}

	log.info("Added a dog", { userId: ownerUserId, dogId });
	return flashAndRedirect("added", parsed.data.name);
}

export async function updateDog(dogId: string, _prev: DogFormResponse | undefined, formData: FormData): Promise<DogFormResponse> {
	const session = await requireOwner();
	if (isDalError(session)) return session;
	const { demoSessionId, id: ownerUserId } = session.user;
	if (!isDogId(dogId)) {
		log.warn("Refused dog update, not a dog id", { userId: ownerUserId });
		return err(DOG_GONE_MESSAGE, "NOT_FOUND");
	}

	const parsed = dogFormSchema.safeParse(readDogFormData(formData));
	if (!parsed.success) {
		log.warn("Rejected dog update, invalid fields", { userId: ownerUserId, dogId });
		return errForm(DOG_FORM_INVALID_MESSAGE, parsed.error, "VALIDATION");
	}

	let name: string;
	try {
		// The scope is in the write itself, so a dog removed in another tab, another owner's or a made-up id all fail here.
		const dog = await prisma.dog.update({
			where: { id: dogId, demoSessionId, ownerUserId, removedAt: null },
			data: parsed.data,
			select: { name: true },
		});
		name = dog.name;
	} catch (error) {
		if (isPrismaError(error, "P2025")) {
			log.warn("Refused dog update, not on this account", { userId: ownerUserId, dogId });
			return err(DOG_GONE_MESSAGE, "NOT_FOUND");
		}
		log.error("Failed to update a dog", { userId: ownerUserId, dogId }, toError(error));
		return err(DOG_SAVE_FAILED_MESSAGE, "SERVER");
	}

	log.info("Updated a dog", { userId: ownerUserId, dogId });
	return flashAndRedirect("updated", name);
}

export async function removeDog(dogId: string): Promise<ActionResponse> {
	const session = await requireOwner();
	if (isDalError(session)) return session;
	const { demoSessionId, id: ownerUserId } = session.user;
	if (!isDogId(dogId)) {
		log.warn("Refused dog removal, not a dog id", { userId: ownerUserId });
		return err(DOG_GONE_MESSAGE, "NOT_FOUND");
	}

	let name: string;
	try {
		// Nothing references a dog until class-booking adds bookings, so a removed dog is always deleted. class-booking sets
		// removedAt instead for a dog its bookings reference. An already-removed dog is "no longer on your account".
		const dog = await prisma.dog.delete({
			where: { id: dogId, demoSessionId, ownerUserId, removedAt: null },
			select: { name: true },
		});
		name = dog.name;
	} catch (error) {
		if (isPrismaError(error, "P2025")) {
			log.warn("Refused dog removal, not on this account", { userId: ownerUserId, dogId });
			return err(DOG_GONE_MESSAGE, "NOT_FOUND");
		}
		log.error("Failed to remove a dog", { userId: ownerUserId, dogId }, toError(error));
		return err(DOG_SAVE_FAILED_MESSAGE, "SERVER");
	}

	log.info("Removed a dog", { userId: ownerUserId, dogId });
	return flashAndRedirect("removed", name);
}
```

The DAL errors pass through unchanged. An expired demo returns `DEMO_EXPIRED_MESSAGE` with code `EXPIRED`, and an admin
gets `FORBIDDEN`. If tsc rejects `return session` (a `ResponseError`) as a `DogFormResponse`, stop and log a plan
problem rather than casting.

Done when: `npm run checks` passes.

### 6. Tokens and UI kit additions

Files: `app/globals.css` (change), `components/ui/button-classes.ts` (change), `components/ui/icons.tsx` (change),
`components/ui/PageHeader.tsx` (change), `components/ui/TextArea.tsx` (new)

**`app/globals.css`**, inside `@theme`:

- after `--color-danger-soft`, add `--color-danger-hover: #872b1e; /* danger buttons on hover; danger-quiet text on hover */`.
  It merges the design's `#872b1e` and `#7a2217`
- after `--animate-breathe`, add `--animate-fade: fade 360ms var(--ease-calm);` and
  `--animate-sheet: sheet 360ms var(--ease-calm);`, and next to the existing keyframes:

```css
	@keyframes fade {
		from {
			opacity: 0;
		}
		to {
			opacity: 1;
		}
	}
	@keyframes sheet {
		from {
			transform: translateY(100%);
		}
		to {
			transform: none;
		}
	}
```

- update the comment above the animations to say the confirm dialog fades in (a bottom sheet slides up below sm). The
  existing reduced-motion rule already stops them.

**`components/ui/button-classes.ts`**: widen `ButtonVariant` to
`"primary" | "secondary" | "quiet" | "danger" | "danger-quiet"` and add to `VARIANTS`:

```ts
	// For the one action on a screen that destroys something (Remove dog). Light text on danger, as on brand.
	danger: "border-danger bg-danger text-brand-contrast hover:border-danger-hover hover:bg-danger-hover hover:text-brand-contrast",
	"danger-quiet": "border-danger bg-transparent text-danger hover:bg-danger-soft hover:text-danger-hover",
```

**`components/ui/icons.tsx`**: add two `LineIcon` icons after `CalendarIcon`, the same shape as the others:

- `BackIcon`: `<path d="M15 5l-7 7 7 7" />`
- `PawIcon`: `<circle cx="7" cy="10" r="1.8" /><circle cx="11" cy="6.8" r="1.8" /><circle cx="15.5" cy="7.2" r="1.8" /><circle cx="18.2" cy="11.2" r="1.8" /><path d="M12.4 11.5c2.6 0 5 2.6 4.4 5-.5 2-3 1.8-4.4 1.2-1.4.6-4 .8-4.5-1.2-.6-2.4 1.9-5 4.5-5z" />`

**`components/ui/PageHeader.tsx`**: add `action?: ReactNode` to the props ("a button or note under the lead"). Render
`{action ? <div className="mt-6">{action}</div> : null}` after the lead. Update the doc comment.

**`components/ui/TextArea.tsx`**: the multi-line twin of `Field`, with the same label, hint, error and `aria-*`
wiring, plus an `optional` marker:

```tsx
import type { ComponentProps } from "react";
import { ErrorIcon } from "@/components/ui/icons";

export type TextAreaProps = Omit<ComponentProps<"textarea">, "id"> & {
	id: string;
	label: string;
	hint?: string;
	error?: string;
	required?: boolean;
	/** Shows "(optional)" after the label. */
	optional?: boolean;
};

/** A labelled multi-line input, styled and wired like Field. Forms use noValidate and the server validates. */
export function TextArea({ id, label, hint, error, required, optional, ...rest }: TextAreaProps) {
	const describedBy = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(" ") || undefined;
	return (
		<div className="grid gap-1.5">
			<label htmlFor={id} className="text-sm font-semibold text-ink">
				{label}
				{optional ? <span className="font-normal text-ink-muted"> (optional)</span> : null}
			</label>
			{hint ? (
				<span id={`${id}-hint`} className="text-sm text-ink-muted">
					{hint}
				</span>
			) : null}
			<textarea
				id={id}
				aria-required={required || undefined}
				aria-invalid={error ? true : undefined}
				aria-describedby={describedBy}
				className="min-h-32 w-full resize-y rounded-sm border-2 border-border-strong bg-surface-raised px-3.5 py-2.5 text-base text-ink transition-colors placeholder:text-ink-muted hover:border-ink-muted focus-visible:border-focus aria-invalid:border-danger disabled:cursor-not-allowed disabled:border-border disabled:bg-surface-sunken disabled:text-ink-muted"
				{...rest}
			/>
			{error ? (
				<span id={`${id}-error`} className="flex items-start gap-1.5 text-sm font-medium text-danger">
					<ErrorIcon className="mt-0.5 size-4.5 shrink-0" />
					<span>{error}</span>
				</span>
			) : null}
		</div>
	);
}
```

Done when: `npm run checks` passes and `node scripts/check-ui-tokens.mjs` (or the gate's `ui tokens` step) reports
nothing for these files.

### 7. Shared live region, confirm dialog and dog avatar

Files: `components/LiveStatus.tsx` (new), `app/timetable/_components/TimetableStatus.tsx` (change),
`components/ui/ConfirmDialog.tsx` (new), `components/DogAvatar.tsx` (new)

**`components/LiveStatus.tsx`**: move the body of `app/timetable/_components/TimetableStatus.tsx` here unchanged,
except for the names and comments: `TimetableStatusRegion` becomes `LiveStatusRegion`, `TimetableSummary` becomes
`LiveStatus`, and the comments describe a shared polite announcement region that sits in a layout, so it stays
mounted while the page below it changes. Keep `"use client"`.

**`app/timetable/_components/TimetableStatus.tsx`**: replace its contents with a re-export, so the timetable and its
tests are untouched:

```ts
// The timetable's names for the shared live region (components/LiveStatus.tsx).
export { LiveStatusRegion as TimetableStatusRegion, LiveStatus as TimetableSummary } from "@/components/LiveStatus";
```

**`components/ui/ConfirmDialog.tsx`**: a client component that owns its trigger button and a native modal `<dialog>`.
It is generic, because class-booking's "Cancel this booking?" will use it too. The confirm button is not a form
submit: it calls `onConfirm`, so the dialog can sit inside another form.

```tsx
"use client";

import { useId, useRef, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import type { ButtonVariant } from "@/components/ui/button-classes";

type ConfirmDialogProps = {
	triggerLabel: string;
	triggerVariant?: ButtonVariant;
	triggerClassName?: string;
	/** Busy state for the trigger while the confirmed action runs. */
	triggerPending?: boolean;
	title: string;
	/** The body text. */
	children: ReactNode;
	confirmLabel: string;
	cancelLabel: string;
	onConfirm: () => void;
};

/**
 * A confirmation in a native modal <dialog>: the page behind is inert, Tab stays inside, and Escape or a click on the
 * backdrop cancels. Focus starts on the cancel button (first in the DOM) and goes back to the trigger on close. Below sm
 * it is a bottom sheet with the buttons stacked, cancel below.
 */
export function ConfirmDialog({
	triggerLabel,
	triggerVariant = "secondary",
	triggerClassName,
	triggerPending,
	title,
	children,
	confirmLabel,
	cancelLabel,
	onConfirm,
}: ConfirmDialogProps) {
	const dialogRef = useRef<HTMLDialogElement>(null);
	const triggerRef = useRef<HTMLButtonElement>(null);
	const titleId = useId();
	function confirm() {
		dialogRef.current?.close();
		onConfirm();
	}
	return (
		<>
			<Button
				ref={triggerRef}
				variant={triggerVariant}
				className={triggerClassName}
				pending={triggerPending}
				aria-haspopup="dialog"
				onClick={() => dialogRef.current?.showModal()}
			>
				{triggerLabel}
			</Button>
			{/* Never put a display utility on the dialog itself: it would override the browser's display: none when closed. */}
			<dialog
				ref={dialogRef}
				aria-labelledby={titleId}
				onClick={(event) => {
					if (event.target === event.currentTarget) event.currentTarget.close();
				}}
				onClose={() => triggerRef.current?.focus()}
				className="m-auto w-full max-w-lg rounded-xl bg-surface-raised p-0 text-ink shadow-overlay backdrop:bg-ink/45 open:animate-fade max-sm:mb-0 max-sm:max-w-full max-sm:rounded-b-none max-sm:open:animate-sheet"
			>
				<div aria-hidden="true" className="mx-auto mt-2.5 h-1 w-12 rounded-full bg-border-strong sm:hidden" />
				<div className="grid gap-4 p-6">
					<h2 id={titleId} className="text-2xl">
						{title}
					</h2>
					<p>{children}</p>
				</div>
				<div className="flex flex-wrap justify-end gap-3 px-6 pb-6 max-sm:flex-col-reverse">
					<Button variant="secondary" className="max-sm:w-full" onClick={() => dialogRef.current?.close()}>
						{cancelLabel}
					</Button>
					<Button variant="danger" className="max-sm:w-full" onClick={confirm}>
						{confirmLabel}
					</Button>
				</div>
			</dialog>
		</>
	);
}
```

`Button` spreads its props onto `<button>`, so `ref` reaches it in React 19. If tsc rejects `ref` on `Button`, add
`ref?: Ref<HTMLButtonElement>` to `ButtonProps` and pass it through explicitly.

**`components/DogAvatar.tsx`**: the 8 illustrated dog faces as inline SVG, coloured only with token classes. Each
avatar is one of the app's tone pairs: a soft fill and its strong line. The design's sixth avatar (`#e4dfd0` and
`#3b4a42`) merges into `border` and `ink`.

```tsx
type AvatarSize = "sm" | "md" | "lg" | "fill";
type Ears = "floppy" | "pointy" | "round" | "long" | "folded";

const SIZES: Record<AvatarSize, string> = { sm: "size-8", md: "size-12", lg: "size-18", fill: "size-full" };

// Static class strings, so Tailwind sees every class. Index = the Dog's avatar (0 to 7, AVATAR_COUNT in lib/dogs/dog-rules.ts).
const AVATARS: readonly { ears: Ears; fill: string; line: string; nose: string }[] = [
	{ ears: "floppy", fill: "fill-brand-soft", line: "stroke-brand", nose: "fill-brand" },
	{ ears: "pointy", fill: "fill-accent-soft", line: "stroke-accent", nose: "fill-accent" },
	{ ears: "round", fill: "fill-surface-sunken", line: "stroke-ink-muted", nose: "fill-ink-muted" },
	{ ears: "long", fill: "fill-info-soft", line: "stroke-info", nose: "fill-info" },
	{ ears: "folded", fill: "fill-warning-soft", line: "stroke-warning", nose: "fill-warning" },
	{ ears: "pointy", fill: "fill-border", line: "stroke-ink", nose: "fill-ink" },
	{ ears: "floppy", fill: "fill-success-soft", line: "stroke-success", nose: "fill-success" },
	{ ears: "round", fill: "fill-danger-soft", line: "stroke-danger", nose: "fill-danger" },
];

function EarShapes({ ears }: { ears: Ears }) {
	switch (ears) {
		case "floppy":
			return <path d="M21 26c-7 2-8 14-4 20M43 26c7 2 8 14 4 20" />;
		case "pointy":
			return <path d="M21 26l-3-14 11 9M43 26l3-14-11 9" />;
		case "round":
			return (
				<>
					<circle cx="20" cy="24" r="5" />
					<circle cx="44" cy="24" r="5" />
				</>
			);
		case "long":
			return <path d="M21 25c-9 5-9 24-3 30M43 25c9 5 9 24 3 30" />;
		case "folded":
			return <path d="M21 26l-5-6c4-3 9-3 13 0M43 26l5-6c-4-3-9-3-13 0" />;
	}
}

type DogAvatarProps = { avatar: number; size: AvatarSize; /** Omit when the dog's name is next to it: then it is decorative. */ label?: string; className?: string };

/** One of the illustrated dog faces (there is no photo upload). An out-of-range index shows the first. */
export function DogAvatar({ avatar, size, label, className }: DogAvatarProps) {
	const style = AVATARS[avatar] ?? AVATARS[0];
	return (
		<svg
			viewBox="0 0 64 64"
			focusable="false"
			{...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
			className={`block shrink-0 overflow-hidden rounded-sm ${SIZES[size]} ${className ?? ""}`}
		>
			<rect width="64" height="64" className={style.fill} />
			<g fill="none" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" className={style.line}>
				<EarShapes ears={style.ears} />
				<ellipse cx="32" cy="36" rx="13" ry="14.5" />
				<path d="M25 33.5q3 2.6 6 0M33 33.5q3 2.6 6 0" />
				<path d="M32 43v2.5M28.8 46.6q3.2 2.4 6.4 0" />
			</g>
			<ellipse cx="32" cy="41.2" rx="3.2" ry="2.1" className={style.nose} />
		</svg>
	);
}
```

Format the props type over several lines, as Prettier does. No `"use client"`: it has no state, so server and client
components can both use it.

Done when: `npm run checks` passes, `npm run test:silent` still passes (the timetable tests import the old names), and
the timetable's filter announcement still works in the browser.

### 8. My dogs list

Files: `app/dogs/layout.tsx` (new), `app/dogs/page.tsx` (new), `app/dogs/error.tsx` (new),
`app/dogs/_components/DogCard.tsx` (new), `app/dogs/_components/DogFlash.tsx` (new),
`app/dogs/_components/DogCapNote.tsx` (new)

**`app/dogs/layout.tsx`**: the same belt-and-braces gate as `app/account/layout.tsx`, plus the live region. It sits
above the pages, so it stays mounted when an action redirects from a form to the list:

```tsx
import { LiveStatusRegion } from "@/components/LiveStatus";
import { requireOwnerPage } from "@/lib/dal";

// Belt and braces: every page checks too, so the layout can't be the only gate. The live region announces the flash
// ("Biscuit has been added.") and stays mounted while an action redirects from a form to the list.
export default async function DogsLayout({ children }: LayoutProps<"/dogs">) {
	await requireOwnerPage("/dogs");
	return <LiveStatusRegion>{children}</LiveStatusRegion>;
}
```

**`app/dogs/_components/DogFlash.tsx`** (client):

```tsx
"use client";

import { useEffect } from "react";
import { LiveStatus } from "@/components/LiveStatus";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { DOG_FLASH_COOKIE, DOG_FLASH_PATH } from "@/lib/dogs/flash";

/**
 * The success notice after a dog action. Shown once: it deletes its cookie on mount, so a refresh or a later visit to My
 * dogs doesn't repeat it. The banner has no live role; the layout's live region announces the text instead.
 */
export function DogFlash({ message }: { message: string }) {
	useEffect(() => {
		document.cookie = `${DOG_FLASH_COOKIE}=; Max-Age=0; Path=${DOG_FLASH_PATH}; SameSite=Lax`;
	}, []);
	return (
		<div className="mb-6">
			<AlertBanner tone="success" title={message} live={false} />
			<LiveStatus text={message} />
		</div>
	);
}
```

**`app/dogs/_components/DogCapNote.tsx`**: `export function DogCapNote()` returns
`<AlertBanner tone="info" live={false} title={DOG_CAP_NOTE} />` (import `DOG_CAP_NOTE` from `lib/dogs/dog-rules`).
The list page and `/dogs/new` both use it.

**`app/dogs/_components/DogCard.tsx`** (server component). The design's dog card: avatar and name side by side, the
notes under a divider, and an Edit button:

```tsx
import { DogAvatar } from "@/components/DogAvatar";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { Card } from "@/components/ui/Card";
import type { OwnerDog } from "@/lib/dal/dogs";
import { formatDogAge } from "@/lib/dogs/dog-rules";

/** One dog on My dogs. The avatar is decorative: the name is next to it. Notes are plain text, line breaks kept. */
export function DogCard({ dog }: { dog: OwnerDog }) {
	const headingId = `dog-${dog.id}`;
	return (
		<Card as="article" aria-labelledby={headingId} className="grid content-start gap-4">
			<div className="flex items-center gap-4">
				<DogAvatar avatar={dog.avatar} size="lg" />
				<div className="min-w-0">
					<h2 id={headingId} className="text-xl break-words">
						{dog.name}
					</h2>
					<p className="text-sm text-ink-muted">{`${dog.breed}, ${formatDogAge(dog.ageYears)}`}</p>
				</div>
			</div>
			<p className={`border-t border-border pt-3 text-sm break-words whitespace-pre-line ${dog.notes ? "text-ink" : "text-ink-muted"}`}>
				{dog.notes ?? "No notes."}
			</p>
			<ButtonLink href={`/dogs/${dog.id}/edit`} variant="secondary" size="sm" className="justify-self-start">
				Edit<span className="sr-only"> {dog.name}</span>
			</ButtonLink>
		</Card>
	);
}
```

**`app/dogs/page.tsx`**:

```tsx
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { DogCapNote } from "@/app/dogs/_components/DogCapNote";
import { DogCard } from "@/app/dogs/_components/DogCard";
import { DogFlash } from "@/app/dogs/_components/DogFlash";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { EmptyState } from "@/components/ui/EmptyState";
import { PawIcon, PlusIcon } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/PageHeader";
import { requireOwnerPage } from "@/lib/dal";
import { listOwnerDogs } from "@/lib/dal/dogs";
import { MAX_DOGS } from "@/lib/dogs/dog-rules";
import { DOG_FLASH_COOKIE, dogFlashMessage } from "@/lib/dogs/flash";

export const metadata: Metadata = { title: "My dogs" };

export default async function DogsPage() {
	await requireOwnerPage("/dogs");
	const [dogs, cookieStore] = await Promise.all([listOwnerDogs(), cookies()]);
	const flash = dogFlashMessage(cookieStore.get(DOG_FLASH_COOKIE)?.value);
	const addButton = (
		<ButtonLink href="/dogs/new">
			Add a dog
			<PlusIcon className="size-5" />
		</ButtonLink>
	);
	// No button above the empty state (it has its own); at the cap the button becomes the note.
	const headerAction = dogs.length === 0 ? null : dogs.length >= MAX_DOGS ? <DogCapNote /> : addButton;
	return (
		<>
			<PageHeader
				eyebrow="My dogs"
				title="Your dogs"
				lead="Tell us about each dog once. You can then book any of them in a click."
				action={headerAction}
			/>
			<div className="mx-auto w-full max-w-6xl px-5 pb-16">
				{flash ? <DogFlash key={flash} message={flash} /> : null}
				{dogs.length === 0 ? (
					<EmptyState icon={<PawIcon className="size-14 text-brand" />} title="No dogs yet" action={addButton}>
						Add your first dog to start booking. It takes a minute.
					</EmptyState>
				) : (
					<div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
						{dogs.map((dog) => (
							<DogCard key={dog.id} dog={dog} />
						))}
					</div>
				)}
			</div>
		</>
	);
}
```

Layout: one column on phones, two from `sm` and three from `lg` (the design's `grid--3`).

**`app/dogs/error.tsx`**: the design's error state. Like `app/error.tsx`, it logs nothing (instrumentation does):

```tsx
"use client";

import { AlertBanner } from "@/components/ui/AlertBanner";
import { Button } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/PageHeader";

// The dog pages' boundary: a read that fails shows the design's error state under the page header. Nothing about the
// error is shown or logged here: instrumentation.ts logs it on the server.
export default function DogsError({ retry }: { error: unknown; retry: () => void }) {
	return (
		<>
			<PageHeader eyebrow="My dogs" title="Your dogs" />
			<div className="mx-auto w-full max-w-6xl px-5 pb-16">
				<AlertBanner tone="error" title="We could not load your dogs.">
					<p>Try again in a moment.</p>
					<div className="pt-1.5">
						<Button variant="secondary" size="sm" onClick={() => retry()}>
							Try again
						</Button>
					</div>
				</AlertBanner>
			</div>
		</>
	);
}
```

Done when: `npm run checks` passes. Signed in as a fresh demo's owner, `/dogs` shows Biscuit ("Beagle, 6 years") then
Juniper ("Border Collie, 1 year") with their notes, and the "Add a dog" button under the header. `/dogs` as the admin
goes to `/sign-in?need=owner&next=%2Fdogs`. Signed out, `/dogs` goes to sign-in with `next=/dogs`.

### 9. Add and edit pages with the dog form

Files: `app/dogs/_components/AvatarPicker.tsx` (new), `app/dogs/_components/DogForm.tsx` (new),
`app/dogs/_components/DogFormPage.tsx` (new), `app/dogs/new/page.tsx` (new), `app/dogs/[id]/edit/page.tsx` (new)

**`app/dogs/_components/DogFormPage.tsx`** (server): the form pages' shell. A breadcrumb back to My dogs, the h1, then
the content, in a 36rem column (`max-w-xl`, the design's form container) that stays centred on wide screens:

```tsx
import Link from "next/link";
import type { ReactNode } from "react";
import { BackIcon } from "@/components/ui/icons";

export function DogFormPage({ title, children }: { title: string; children: ReactNode }) {
	return (
		<div className="mx-auto w-full max-w-xl px-5 pt-10 pb-16">
			<nav aria-label="Breadcrumb" className="mb-4 text-sm">
				<Link href="/dogs" className="inline-flex min-h-11 items-center gap-1.5">
					<BackIcon className="size-4" />
					My dogs
				</Link>
			</nav>
			<h1 className="mb-8 text-3xl break-words sm:text-4xl">{title}</h1>
			{children}
		</div>
	);
}
```

**`app/dogs/_components/AvatarPicker.tsx`** (used only inside `DogForm`, so it needs no directive). A radio group:
four to a row on phones, all eight from `sm`. The radios are invisible over each face, and the label shows the checked
and focus states:

```tsx
import { DogAvatar } from "@/components/DogAvatar";
import { ErrorIcon } from "@/components/ui/icons";
import { AVATAR_COUNT } from "@/lib/dogs/dog-rules";

type AvatarPickerProps = { value: number; onChange: (avatar: number) => void; error?: string; className?: string };

/** The avatar radio group: legend "Avatar", each option labelled "Avatar 1" to "Avatar 8". */
export function AvatarPicker({ value, onChange, error, className }: AvatarPickerProps) {
	const describedBy = error ? "dog-avatar-hint dog-avatar-error" : "dog-avatar-hint";
	return (
		<fieldset aria-describedby={describedBy} className={className}>
			<legend className="text-sm font-semibold text-ink">Avatar</legend>
			<span id="dog-avatar-hint" className="mt-1.5 block text-sm text-ink-muted">
				Pick one. There is no photo upload.
			</span>
			<div className="mt-2 grid grid-cols-4 gap-3 sm:grid-cols-8">
				{Array.from({ length: AVATAR_COUNT }, (_, avatar) => (
					<label
						key={avatar}
						className="relative grid aspect-square min-w-11 cursor-pointer place-items-center rounded-sm border-2 border-transparent has-checked:border-brand has-checked:ring-3 has-checked:ring-brand-soft has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-focus"
					>
						<input
							type="radio"
							id={`dog-avatar-${avatar}`}
							name="avatar"
							value={avatar}
							checked={value === avatar}
							onChange={() => onChange(avatar)}
							aria-label={`Avatar ${avatar + 1}`}
							className="absolute inset-0 m-0 size-full cursor-pointer opacity-0"
						/>
						<DogAvatar avatar={avatar} size="fill" />
					</label>
				))}
			</div>
			{error ? (
				<span id="dog-avatar-error" className="mt-1.5 flex items-start gap-1.5 text-sm font-medium text-danger">
					<ErrorIcon className="mt-0.5 size-4.5 shrink-0" />
					<span>{error}</span>
				</span>
			) : null}
		</fieldset>
	);
}
```

**`app/dogs/_components/DogForm.tsx`** (client). One `useActionState` runs both save and remove, so one alert area
shows any failure and focus moves to it, as in `SignInForm`:

```tsx
"use client";

import Link from "next/link";
import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import type { ActionResponse } from "@kithamm/action-response";
import { AvatarPicker } from "@/app/dogs/_components/AvatarPicker";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Button } from "@/components/ui/Button";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { ErrorSummary } from "@/components/ui/ErrorSummary";
import { Field } from "@/components/ui/Field";
import { TextArea } from "@/components/ui/TextArea";
import type { DogFormResponse } from "@/lib/dogs/dog-form";

export type DogFormValues = { name: string; breed: string; ageYears: string; notes: string; avatar: number };

type DogFormProps = {
	initial: DogFormValues;
	saveAction: (previous: DogFormResponse | undefined, formData: FormData) => Promise<DogFormResponse>;
	submitLabel: string;
	pendingLabel: string;
	/** Edit only: the saved name (for the dialog title) and the remove action, bound to the dog's id. */
	remove?: { dogName: string; action: () => Promise<ActionResponse> };
};

type Intent = { kind: "save"; formData: FormData } | { kind: "remove" };

export function DogForm({ initial, saveAction, submitLabel, pendingLabel, remove }: DogFormProps) {
	const [state, dispatch, pending] = useActionState<DogFormResponse | undefined, Intent>(async (previous, intent) => {
		if (intent.kind === "remove") return remove ? remove.action() : previous;
		return saveAction(previous, intent.formData);
	}, undefined);
	// Which button started the action in flight, so only that one shows busy. Set in event handlers, never in an effect.
	const [lastIntent, setLastIntent] = useState<Intent["kind"]>("save");
	// Controlled, so typed values survive React resetting the form after the action, whatever the failure.
	const [values, setValues] = useState(initial);
	const alertRef = useRef<HTMLDivElement>(null);
	const fields = state && !state.ok ? state.fields : undefined;
	const fieldErrors = [
		fields?.name ? { fieldId: "dog-name", message: fields.name } : null,
		fields?.breed ? { fieldId: "dog-breed", message: fields.breed } : null,
		fields?.ageYears ? { fieldId: "dog-age", message: fields.ageYears } : null,
		fields?.notes ? { fieldId: "dog-notes", message: fields.notes } : null,
		fields?.avatar ? { fieldId: "dog-avatar-0", message: fields.avatar } : null,
	].filter((entry) => entry !== null);
	const failure = state && !state.ok && fieldErrors.length === 0 ? state : null;
	const saving = pending && lastIntent === "save";
	const removing = pending && lastIntent === "remove";
	// Every failure moves focus to the summary or the alert, so keyboard and screen reader users land on what went wrong.
	useEffect(() => {
		if (state && !state.ok) alertRef.current?.focus();
	}, [state]);

	function update<K extends keyof DogFormValues>(key: K, value: DogFormValues[K]) {
		setValues((current) => ({ ...current, [key]: value }));
	}

	return (
		<>
			{fieldErrors.length > 0 ? (
				<div className="mb-6">
					<ErrorSummary ref={alertRef} errors={fieldErrors} />
				</div>
			) : failure ? (
				<AlertBanner ref={alertRef} focusable id="dog-form-error" tone="error" title={failure.message} className="mb-6">
					{failure.code === "NOT_FOUND" ? (
						<p>
							<Link href="/dogs">Go to My dogs</Link>
						</p>
					) : null}
					{failure.code === "EXPIRED" ? (
						<p>
							<Link href="/sign-in">Create a new demo account</Link>
						</p>
					) : null}
				</AlertBanner>
			) : null}
			<form action={(formData) => dispatch({ kind: "save", formData })} onSubmit={() => setLastIntent("save")} noValidate>
				<Field
					id="dog-name"
					name="name"
					label="Name"
					autoComplete="off"
					required
					value={values.name}
					onChange={(event) => update("name", event.target.value)}
					error={fields?.name}
				/>
				<div className="mt-5 grid gap-5 sm:grid-cols-2">
					<Field
						id="dog-breed"
						name="breed"
						label="Breed"
						hint="A cross or 'not sure' is fine."
						required
						value={values.breed}
						onChange={(event) => update("breed", event.target.value)}
						error={fields?.breed}
					/>
					<Field
						id="dog-age"
						name="ageYears"
						label="Age in years"
						hint="Enter 0 for under one year."
						inputMode="numeric"
						autoComplete="off"
						required
						value={values.ageYears}
						onChange={(event) => update("ageYears", event.target.value)}
						error={fields?.ageYears}
					/>
				</div>
				<div className="mt-5">
					<TextArea
						id="dog-notes"
						name="notes"
						label="Notes"
						optional
						hint="Anything the instructor should know: nerves, joints, favourite corner."
						value={values.notes}
						onChange={(event) => update("notes", event.target.value)}
						error={fields?.notes}
					/>
				</div>
				<AvatarPicker className="mt-6" value={values.avatar} onChange={(avatar) => update("avatar", avatar)} error={fields?.avatar} />
				<div className="mt-8 flex flex-wrap items-center gap-3">
					<Button type="submit" pending={saving} disabled={pending}>
						{saving ? pendingLabel : submitLabel}
					</Button>
					<ButtonLink href="/dogs" variant="quiet">
						Cancel
					</ButtonLink>
					{remove ? (
						<ConfirmDialog
							triggerLabel={removing ? "Removing…" : "Remove dog"}
							triggerVariant="danger-quiet"
							triggerClassName="ms-auto"
							triggerPending={removing}
							title={`Remove ${remove.dogName}?`}
							confirmLabel="Remove dog"
							cancelLabel="Keep dog"
							onConfirm={() => {
								setLastIntent("remove");
								startTransition(() => dispatch({ kind: "remove" }));
							}}
						>
							Upcoming bookings for this dog will be cancelled. Past bookings stay in your history.
						</ConfirmDialog>
					) : null}
				</div>
			</form>
		</>
	);
}
```

Age is a text input with `inputMode="numeric"`, not `type="number"`, and no field sets `maxLength`. That way "two",
"31" and a 31-character name reach the server and get its errors (description, Done when).

**`app/dogs/new/page.tsx`**:

```tsx
import type { Metadata } from "next";
import { createDog } from "@/app/actions/dogs";
import { DogCapNote } from "@/app/dogs/_components/DogCapNote";
import { DogForm } from "@/app/dogs/_components/DogForm";
import { DogFormPage } from "@/app/dogs/_components/DogFormPage";
import { requireOwnerPage } from "@/lib/dal";
import { countOwnerDogs } from "@/lib/dal/dogs";
import { MAX_DOGS } from "@/lib/dogs/dog-rules";

export const metadata: Metadata = { title: "Add a dog" };

export default async function NewDogPage() {
	await requireOwnerPage("/dogs/new");
	const count = await countOwnerDogs();
	return (
		<DogFormPage title="Add a dog">
			{count >= MAX_DOGS ? (
				<DogCapNote />
			) : (
				<DogForm
					initial={{ name: "", breed: "", ageYears: "", notes: "", avatar: 0 }}
					saveAction={createDog}
					submitLabel="Add dog"
					pendingLabel="Adding dog…"
				/>
			)}
		</DogFormPage>
	);
}
```

**`app/dogs/[id]/edit/page.tsx`**:

```tsx
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { removeDog, updateDog } from "@/app/actions/dogs";
import { DogForm } from "@/app/dogs/_components/DogForm";
import { DogFormPage } from "@/app/dogs/_components/DogFormPage";
import { requireOwnerPage } from "@/lib/dal";
import { findOwnerDog } from "@/lib/dal/dogs";

export const metadata: Metadata = { title: "Edit a dog" };

export default async function EditDogPage({ params }: PageProps<"/dogs/[id]/edit">) {
	const { id } = await params;
	await requireOwnerPage(`/dogs/${encodeURIComponent(id)}/edit`);
	// Removed, missing and another owner's or demo's dog all look the same: a 404.
	const dog = await findOwnerDog(id);
	if (!dog) notFound();
	return (
		<DogFormPage title={`Edit ${dog.name}`}>
			<DogForm
				initial={{ name: dog.name, breed: dog.breed, ageYears: String(dog.ageYears), notes: dog.notes ?? "", avatar: dog.avatar }}
				saveAction={updateDog.bind(null, dog.id)}
				submitLabel="Save changes"
				pendingLabel="Saving…"
				remove={{ dogName: dog.name, action: removeDog.bind(null, dog.id) }}
			/>
		</DogFormPage>
	);
}
```

Done when: `npm run checks` passes, and in the browser as a fresh demo's owner:

- adding "Biscuit" returns to My dogs with "Biscuit has been added." and a new card, and a refresh no longer shows the
  flash
- an empty submit shows the error summary with three errors (name, breed and age) and focus on it
- "two" and "31" as the age, or a 31-character name, show their errors with every typed value kept
- editing shows "Edit Biscuit" filled in, "Save changes" returns with "Biscuit has been updated.", and "Cancel" returns
  unchanged
- "Remove dog" opens the dialog with focus on "Keep dog". Escape and "Keep dog" close it with focus back on "Remove
  dog". "Remove dog" in the dialog returns to My dogs with "Biscuit has been removed."
- with 10 dogs, `/dogs` shows the note instead of the button and `/dogs/new` shows the note instead of the form
- `/dogs/<made-up-id>/edit` is the 404 page

### 10. "My dogs" in the owner nav

Files: `lib/site/navigation.ts` (change)

Change `OWNER_NAV` to
`[CLASSES, TIMETABLE, { label: "My dogs", href: "/dogs" }, INSTRUCTORS, FAQ, { label: "My account", href: "/account" }]`.
The footer and the guest and admin navs don't change.

Done when: `npm run checks` passes. Signed in as an owner, the header and the drawer show "My dogs" after "Timetable",
marked current on `/dogs`, `/dogs/new` and the edit page.

### 11. Unsaved-changes guard

Added for Kit's review request (`feedback.md` #5): Cancel, the breadcrumb, the nav links, a reload or a closed tab
drop typed values without asking.

Files: `lib/site/unsaved-changes.ts` (new)

`beforeunload` alone doesn't cover the request: Cancel, the breadcrumb and the header and drawer links are `next/link`
client navigations, which never fire it (the comment in `app/sign-in/_components/DemoCredentials.tsx` says the same).
So the guard has two halves while the form is dirty:

- a `beforeunload` listener, for a reload, a closed tab and links off the site (the browser's own prompt)
- one capture-phase `click` listener on `document`, for same-site links. It runs before React dispatches the click (Next
  hydrates the App Router onto `document`, and React's `onClick` runs from its bubble-phase listener), so when the
  visitor says no, `event.preventDefault()` makes `next/link`'s `onClick` see `e.defaultPrevented` and skip the
  navigation (`node_modules/next/dist/client/app-dir/link.js`, the `if (e.defaultPrevented) return;` in `onClick`).
  This covers every link on the page, including the header, the drawer and the footer, without touching those
  components.

The question is the browser's `window.confirm`, matching the native `beforeunload` prompt: it is modal, keyboard and
screen-reader accessible, and it lets the click guard answer synchronously (a `ConfirmDialog` would have to cancel the
click and replay the navigation with `router.push` afterwards).

Write the file exactly as:

```ts
import { useEffect } from "react";

/**
 * Whether a click on the page is a plain left click on a same-site link that leaves this page, the only clicks the
 * guard asks about. Modified clicks and `target="_blank"` open a new tab, downloads don't navigate, other origins
 * fire `beforeunload` instead, and a link to this page (the error summary's `#dog-name` links) doesn't leave it.
 */
export function isLeavingLinkClick(event: MouseEvent, currentHref: string): boolean {
	if (event.defaultPrevented || event.button !== 0) return false;
	if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
	const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
	if (!(anchor instanceof HTMLAnchorElement)) return false;
	if ((anchor.target && anchor.target !== "_self") || anchor.hasAttribute("download")) return false;
	const destination = new URL(anchor.href, currentHref);
	const current = new URL(currentHref);
	if (destination.origin !== current.origin) return false;
	return destination.pathname !== current.pathname || destination.search !== current.search;
}

/**
 * While `dirty`, asks before a link, a reload or a closed tab discards what the visitor typed. The browser's back
 * button inside the app and Server Action buttons (sign out, switch role) aren't covered: the App Router can't cancel
 * either.
 */
export function useUnsavedChangesGuard(dirty: boolean, message: string) {
	useEffect(() => {
		if (!dirty) return;
		// Set once the visitor agrees to leave by a link, so a link that loads a full page doesn't ask a second time.
		let leaving = false;
		function warnBeforeUnload(event: BeforeUnloadEvent) {
			if (leaving) return;
			event.preventDefault();
			// Older browsers show the prompt only when returnValue is set as well.
			event.returnValue = "";
		}
		function confirmLeavingLink(event: MouseEvent) {
			if (!isLeavingLinkClick(event, window.location.href)) return;
			if (window.confirm(message)) {
				leaving = true;
				return;
			}
			event.preventDefault();
		}
		window.addEventListener("beforeunload", warnBeforeUnload);
		document.addEventListener("click", confirmLeavingLink, { capture: true });
		return () => {
			window.removeEventListener("beforeunload", warnBeforeUnload);
			document.removeEventListener("click", confirmLeavingLink, { capture: true });
		};
	}, [dirty, message]);
}
```

Nothing imports it yet.

Done when: `npm run checks` passes.

### 12. Guard the dog form

Files: `app/dogs/_components/DogForm.tsx` (change)

1. Import `useUnsavedChangesGuard` from `@/lib/site/unsaved-changes`.
2. Above `export function DogForm`, add the message and a field-by-field comparison (no `Object.keys` cast):

    ```ts
    const UNSAVED_CHANGES_MESSAGE = "Leave this page? Your changes to this dog won't be saved.";

    function differs(values: DogFormValues, initial: DogFormValues): boolean {
    	return (
    		values.name !== initial.name ||
    		values.breed !== initial.breed ||
    		values.ageYears !== initial.ageYears ||
    		values.notes !== initial.notes ||
    		values.avatar !== initial.avatar
    	);
    }
    ```

3. In `DogForm`, after `const [values, setValues] = useState(initial);`, add:

    ```ts
    // Typed values (up to 500 characters of notes) are lost on any navigation away, so ask first while they differ
    // from what the page opened with. A successful save or removal leaves by the action's redirect, which isn't a
    // link click, so it never asks.
    useUnsavedChangesGuard(differs(values, initial), UNSAVED_CHANGES_MESSAGE);
    ```

Nothing else in the form changes. The add form's `initial` is the empty form with Avatar 1, so choosing another avatar
or typing anything makes it dirty; typing a value and deleting it again makes it clean.

Done when: `npm run checks` passes. On `/dogs/new` with nothing typed, Cancel goes straight to My dogs. After typing a
name, Cancel, the breadcrumb and the header's "Timetable" each ask the question: Cancel stays on the form with the typed
values, OK leaves. Reloading asks with the browser's prompt. A field-error summary link still moves to its field
without asking. Saving and removing leave without asking.

## Behaviour the tests must cover

**Existing tests that must change** (the nav now links My dogs, as the description asks):

- `__tests__/unit/lib/site/navigation.test.ts`: the owner's labels become
  `["Classes", "Timetable", "My dogs", "Instructors", "FAQ", "My account"]`. "dogs" comes out of the "never links an
  unbuilt page" word list.
- `__tests__/unit/components/SiteHeader.test.tsx`: the same owner list (line 48). "my dogs" comes out of `UNBUILT`.

**Validation** (`dogFormSchema`, and through the actions):

- every field is trimmed, so whitespace only counts as empty
- name: empty gives "Enter your dog's name."; 30 characters is accepted; 31 gives "Use 30 characters or fewer."
- breed: empty gives "Enter a breed. 'Not sure' is fine."; 60 accepted; 61 gives "Use 60 characters or fewer."
- age: empty gives "Enter an age. Use 0 for under one year."; 0 and 30 accepted; 31, "two", "1.5", "-1" and "1e1" give "Enter a
  whole number from 0 to 30."
- notes: empty is stored as null; 500 accepted; 501 gives "Use 500 characters or fewer."
- avatar: "0" to "7" accepted; "8", "-1", "a", "" and missing are rejected
- one message per field, so an empty name shows only the "Enter" message

**Actions** (integration, against `postgres_test`):

- each action rejects a missing session, an expired demo (code `EXPIRED`, `DEMO_EXPIRED_MESSAGE`) and an admin session
  (`FORBIDDEN`) before touching the database
- create: saves the trimmed values for the session's owner and demo, sets the flash cookie, and redirects to `/dogs`.
  At 10 live dogs it returns the cap message and creates nothing. Removed dogs don't count toward the cap. Two
  concurrent creates at 9 dogs end with exactly 10.
- update: changes only the owner's live dog. Another owner's dog, another demo's dog, a removed dog (`removedAt` set),
  a missing id and an over-long id all return "This dog is no longer on your account." and change nothing.
- remove: deletes the owner's live dog and flashes "<name> has been removed.". A second removal of the same dog, and
  another owner's, another demo's or a removed dog, return "no longer on your account" and delete nothing.
- invalid input returns the field errors and writes nothing. A database failure returns "We could not save your dog.
  Try again in a moment."
- logs carry ids only: never the name, breed or notes

**Reads and pages**:

- `listOwnerDogs` returns only the signed-in owner's live dogs in their demo, oldest first. `findOwnerDog` returns null
  for removed, missing, other-owner and other-demo ids, and the edit page 404s for them.
- `/dogs`, `/dogs/new` and `/dogs/[id]/edit`: signed out, they redirect to sign-in with that page as `next` (proxy
  and `requiredRole`). As the admin, they redirect to the owner sign-in notice. `safeNextPath` refuses `/dogs` paths
  for an admin.
- list: the cards show the avatar, name, "Beagle, 6 years", "under 1 year" for 0, "1 year" for 1, the notes or "No
  notes.", and "Edit" with the dog's name for screen readers. With no dogs it shows the empty state and no header
  button. At 10 dogs the note replaces the button.
- `/dogs/new` at 10 dogs shows the note instead of the form
- flash: `dogFlashMessage` builds "<name> has been added/updated/removed." and returns null for a missing, malformed,
  unknown-kind or over-long value. The list shows the flash and passes the text to the live region. `DogFlash` deletes
  the cookie on mount.
- the error boundary shows "We could not load your dogs." / "Try again in a moment." and its "Try again" calls `retry`

**Starter dogs**: a new demo session's owner has Biscuit (Beagle, 6, avatar 0) then Juniper (Border Collie, 1, avatar 3)
with the description's notes, in the same transaction (a failed creation leaves no dogs). The admin login has none.
Deleting the demo session deletes its dogs.

**Form and dialog** (unit, jsdom; mock `showModal` and `close`):

- the add form starts with Avatar 1 checked. The edit form is filled in and titled "Edit <name>".
- field errors show the summary, focused, linking to each field, with `aria-invalid` and the typed values kept
- "no longer on your account" shows the alert with a link to My dogs; expired shows the expired message with a link
  to sign-in; both keep the typed values
- the submit button shows its busy label and `aria-busy` while saving
- the dialog: "Remove <name>?", the body text, "Keep dog" closes it without removing, Escape (the `cancel` event)
  keeps the dog, "Remove dog" calls the remove action, and focus goes back to the trigger on close
- the avatar picker is a fieldset with legend "Avatar" and radios named "Avatar 1" to "Avatar 8"
- `DogAvatar` is `aria-hidden` without a label and `role="img"` with one

**Unsaved-changes guard** (round 1, `feedback.md` #5; unit, jsdom; mock `window.confirm`):

- `isLeavingLinkClick`: true for a plain left click on a same-origin link to another path, and to the same path with a
  different query. False for a link to the current page or its `#field` hash (the error summary's links), another
  origin, `target="_blank"`, `download`, a modified click (meta, ctrl, shift, alt), a non-left button, an
  already-prevented click, and a click outside any link. A click on an element inside a link (the breadcrumb's icon)
  counts as the link.
- `useUnsavedChangesGuard`: while dirty, a leaving link click calls `confirm` with the message; a "no" prevents the
  click's default and an "OK" doesn't. `beforeunload` is prevented while dirty, and not after an "OK" on a link. When
  not dirty, nothing is asked and nothing is prevented. The listeners are removed on unmount and when it becomes clean.
- `DogForm`: untouched, Cancel asks nothing. After typing in any field or picking another avatar, Cancel asks "Leave
  this page? Your changes to this dog won't be saved."; answering no keeps the typed values on the form. Typing a value
  and deleting it again asks nothing. The edit form, opened with a dog's values, asks nothing until one changes.

**Accessibility** (`npm run test:a11y`): `/dogs` (with dogs, and empty), `/dogs/new`, an edit page and the open remove
dialog pass axe for a signed-in owner.

## Out of scope

- Soft-deleting a dog that bookings reference, and cancelling its upcoming bookings (class-booking: the Booking model
  doesn't exist yet, so every removal deletes the row)
- The booking picker and the studio regulars' dog rows (class-booking)
- Any admin view of dogs (admin-timetable)
- Photo uploads, and a write rate limit
- A loading skeleton for the dog pages (the description doesn't ask for one; the reads are single indexed queries)
- Starter dogs for demo sessions created before this ships
- Guarding the browser's back and forward buttons inside the app, and the header's Server Action buttons (sign out,
  switch role), against unsaved dog-form changes: the App Router can't cancel a history navigation, and those buttons
  are deliberate account actions
- Moving `DemoCredentials`' own `beforeunload` onto the new hook (it works, and the request is about the dog form)

## Assumptions

- The dog table's age column is `ageYears` and the form field is named `ageYears`, so the parsed form is the Prisma
  data as it is.
- Regulars' dogs (class-booking) will also give an age and an avatar, since both columns are required.
- The flash rides in a non-httpOnly cookie on `/dogs` for at most 60 seconds, deleted by the page's script once shown.
  Without JavaScript it shows until the cookie expires.
- Busy labels "Adding dog…", "Saving…" and "Removing…"; the expired alert's link reads "Create a new demo account" and
  goes to `/sign-in`; the "no longer on your account" link reads "Go to My dogs".
- The browser tab title for the edit page is "Edit a dog" (the h1 is "Edit Biscuit"), so metadata needs no extra read.
- An error while loading `/dogs/new` or an edit page also shows "We could not load your dogs." (one boundary for the
  dog pages).
- The dialog's text on danger uses `brand-contrast`, the app's light on-colour text, rather than a new token for the
  design's `#fff`.
- The unsaved-changes guard (`feedback.md` #5) also asks on same-site links, not only `beforeunload` as the request's
  fix says, because Cancel, the breadcrumb and the nav links it names are client navigations that `beforeunload` never
  sees. It asks with the browser's `window.confirm`, worded "Leave this page? Your changes to this dog won't be
  saved.", rather than a styled `ConfirmDialog`.
