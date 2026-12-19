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

type DogAvatarProps = {
	avatar: number;
	size: AvatarSize;
	/** Omit when the dog's name is next to it: then it is decorative. */
	label?: string;
	className?: string;
};

/** One of the illustrated dog faces (there is no photo upload). An out-of-range index shows the first. */
export function DogAvatar({ avatar, size, label, className }: DogAvatarProps) {
	const style = AVATARS[avatar] ?? AVATARS[0];
	return (
		<svg
			viewBox="0 0 64 64"
			focusable="false"
			{...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
			className={`block shrink-0 overflow-hidden rounded-sm ${SIZES[size]}${className ? ` ${className}` : ""}`}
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
