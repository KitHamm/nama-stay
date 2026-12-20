import { DogAvatar } from "@/components/DogAvatar";

/** The dogs on a booking: their avatars, then their names. The avatars are decorative; the names are the text. */
export function BookingDogs({ dogs }: { dogs: { id: string; name: string; avatar: number }[] }) {
	return (
		<span className="flex items-center gap-3">
			<span className="flex gap-1">
				{dogs.map((dog) => (
					<DogAvatar key={dog.id} avatar={dog.avatar} size="sm" />
				))}
			</span>
			{dogs.map((dog) => dog.name).join(", ")}
		</span>
	);
}
