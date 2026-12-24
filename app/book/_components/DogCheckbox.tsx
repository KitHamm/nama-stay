import { DogAvatar } from "@/components/DogAvatar";
import { CheckIcon } from "@/components/ui/icons";
import type { OwnerDog } from "@/lib/dal/dogs";
import { formatDogAge } from "@/lib/dogs/dog-rules";

/**
 * One of the owner's dogs as a card-style checkbox. The input covers the whole label, so the card is one control. A dog
 * that can't be ticked (already booked, or on the waitlist) is disabled and says why in `unavailable`. The input is
 * uncontrolled: its default follows the panel's selection, so the reset React runs after a form action restores the ticks.
 */
export function DogCheckbox({
	dog,
	unavailable,
	note,
	defaultChecked,
	onChange,
}: {
	dog: OwnerDog;
	/** Why the dog can't be ticked, or undefined when it can. */
	unavailable?: string;
	/** A line under the name, such as the hold's deadline. Shown when the dog is unavailable, the breed and age otherwise. */
	note?: string;
	defaultChecked: boolean;
	onChange: (checked: boolean) => void;
}) {
	return (
		<label className="group relative flex min-h-18 cursor-pointer items-center gap-3.5 rounded-lg border-2 border-border-strong bg-surface-raised p-3 transition-colors duration-360 ease-calm hover:border-brand has-checked:border-brand has-checked:bg-brand-soft has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-focus has-disabled:cursor-not-allowed has-disabled:border-border has-disabled:bg-surface-sunken">
			<DogAvatar avatar={dog.avatar} size="md" />
			<span className="min-w-0">
				<span className="block leading-snug font-semibold break-words">{dog.name}</span>
				<span className="block text-sm text-ink-muted">{unavailable ?? note ?? `${dog.breed}, ${formatDogAge(dog.ageYears)}`}</span>
			</span>
			<input
				type="checkbox"
				name="dog"
				value={dog.id}
				defaultChecked={defaultChecked}
				disabled={unavailable !== undefined}
				onChange={(event) => onChange(event.target.checked)}
				className="absolute inset-0 size-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
			/>
			<span
				aria-hidden="true"
				className="ms-auto grid size-6.5 shrink-0 place-items-center rounded-sm border-2 border-border-strong bg-surface-raised group-has-checked:border-brand group-has-checked:bg-brand"
			>
				<CheckIcon className="size-4 text-brand-contrast opacity-0 group-has-checked:opacity-100" />
			</span>
		</label>
	);
}
