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
