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
