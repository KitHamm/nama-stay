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
