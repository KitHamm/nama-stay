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
						className="relative grid aspect-square min-w-11 cursor-pointer place-items-center rounded-sm border-2 border-transparent not-has-checked:hover:border-border-strong has-checked:border-brand has-checked:ring-3 has-checked:ring-brand-soft has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-focus"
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
