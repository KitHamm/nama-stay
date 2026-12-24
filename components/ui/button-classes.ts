// Pure class composition, shared by Button and ButtonLink so a link and a button look the same.

export type ButtonVariant = "primary" | "secondary" | "quiet" | "danger" | "danger-quiet";
export type ButtonSize = "sm" | "md" | "lg";
export type ButtonStyle = { variant?: ButtonVariant; size?: ButtonSize; block?: boolean; className?: string };

// Controls use border-2: Tailwind has no 1.5px border width, and rounding up keeps the edge clearly visible.
// aria-disabled: a control that stays focusable for screen readers but does nothing (a control that stays visible but can't be used).
const BASE =
	"inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-2 rounded-sm border-2 font-semibold leading-tight no-underline transition-colors duration-360 ease-calm disabled:cursor-not-allowed disabled:border-border disabled:bg-surface-sunken disabled:text-ink-muted aria-busy:cursor-progress aria-disabled:cursor-not-allowed aria-disabled:border-border aria-disabled:bg-surface-sunken aria-disabled:text-ink-muted aria-disabled:hover:border-border aria-disabled:hover:bg-surface-sunken aria-disabled:hover:text-ink-muted aria-disabled:hover:shadow-none";
const VARIANTS: Record<ButtonVariant, string> = {
	primary:
		"border-brand bg-brand text-brand-contrast hover:border-brand-hover hover:bg-brand-hover hover:text-brand-contrast hover:shadow-soft",
	secondary: "border-border-strong bg-surface-raised text-brand hover:border-brand hover:bg-brand-soft hover:text-ink",
	quiet: "border-transparent bg-transparent text-brand hover:bg-brand-soft hover:text-ink",
	// For the one action on a screen that destroys something (Remove dog). Light text on danger, as on brand.
	danger: "border-danger bg-danger text-brand-contrast hover:border-danger-hover hover:bg-danger-hover hover:text-brand-contrast",
	"danger-quiet": "border-danger bg-transparent text-danger hover:bg-danger-soft hover:text-danger-hover",
};
const SIZES: Record<ButtonSize, string> = {
	sm: "px-4 py-1.5 text-sm",
	md: "px-5.5 py-2 text-base",
	lg: "min-h-13 px-7.5 py-3 text-lg",
};

export function buttonClasses({ variant = "primary", size = "md", block = false, className }: ButtonStyle = {}): string {
	return [BASE, VARIANTS[variant], SIZES[size], block ? "flex w-full" : "", className ?? ""].filter(Boolean).join(" ");
}

/** The round icon-only button (menu, close). Its accessible name comes from aria-label. */
export const ICON_BUTTON_CLASSES =
	"inline-grid size-11 shrink-0 cursor-pointer place-items-center rounded-full border-2 border-border-strong bg-surface-raised text-ink transition-colors duration-360 ease-calm hover:bg-brand-soft";
