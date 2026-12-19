import type { ReactNode } from "react";

// 24px line icons for the alert tones. Stroke-based so they take the tone colour through currentColor.

export function InfoIcon({ className }: { className?: string }) {
	return (
		<svg
			className={className}
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth={1.8}
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-hidden="true"
			focusable="false"
		>
			<circle cx="12" cy="12" r="9" />
			<path d="M12 11v5M12 8h.01" />
		</svg>
	);
}

export function SuccessIcon({ className }: { className?: string }) {
	return (
		<svg
			className={className}
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth={1.8}
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-hidden="true"
			focusable="false"
		>
			<circle cx="12" cy="12" r="9" />
			<path d="m8 12 3 3 5-6" />
		</svg>
	);
}

export function WarningIcon({ className }: { className?: string }) {
	return (
		<svg
			className={className}
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth={1.8}
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-hidden="true"
			focusable="false"
		>
			<path d="M12 3 2 20h20L12 3z" />
			<path d="M12 10v4M12 17h.01" />
		</svg>
	);
}

export function ErrorIcon({ className }: { className?: string }) {
	return (
		<svg
			className={className}
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth={1.8}
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-hidden="true"
			focusable="false"
		>
			<circle cx="12" cy="12" r="9" />
			<path d="M12 7v6M12 16h.01" />
		</svg>
	);
}

// The site's navigation and footer icons, from the design's icon set. Same stroke settings as the alert icons above.
function LineIcon({ className, children }: { className?: string; children: ReactNode }) {
	return (
		<svg
			className={className}
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth={1.8}
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-hidden="true"
			focusable="false"
		>
			{children}
		</svg>
	);
}

export function CheckIcon({ className }: { className?: string }) {
	return (
		<LineIcon className={className}>
			<path d="M5 12.5l4.5 4.5L19 7.5" />
		</LineIcon>
	);
}

export function MenuIcon({ className }: { className?: string }) {
	return (
		<LineIcon className={className}>
			<path d="M4 7h16M4 12h16M4 17h16" />
		</LineIcon>
	);
}

export function CloseIcon({ className }: { className?: string }) {
	return (
		<LineIcon className={className}>
			<path d="M6 6l12 12M18 6L6 18" />
		</LineIcon>
	);
}

export function ArrowIcon({ className }: { className?: string }) {
	return (
		<LineIcon className={className}>
			<path d="M5 12h14M13 6l6 6-6 6" />
		</LineIcon>
	);
}

export function PlusIcon({ className }: { className?: string }) {
	return (
		<LineIcon className={className}>
			<path d="M12 5v14M5 12h14" />
		</LineIcon>
	);
}

export function ChevronDownIcon({ className }: { className?: string }) {
	return (
		<LineIcon className={className}>
			<path d="m6 9 6 6 6-6" />
		</LineIcon>
	);
}

export function CalendarIcon({ className }: { className?: string }) {
	return (
		<LineIcon className={className}>
			<rect x="4" y="5.5" width="16" height="14" rx="2.5" />
			<path d="M4 10h16M9 3.5v4M15 3.5v4" />
		</LineIcon>
	);
}

export function BackIcon({ className }: { className?: string }) {
	return (
		<LineIcon className={className}>
			<path d="M15 5l-7 7 7 7" />
		</LineIcon>
	);
}

export function PawIcon({ className }: { className?: string }) {
	return (
		<LineIcon className={className}>
			<circle cx="7" cy="10" r="1.8" />
			<circle cx="11" cy="6.8" r="1.8" />
			<circle cx="15.5" cy="7.2" r="1.8" />
			<circle cx="18.2" cy="11.2" r="1.8" />
			<path d="M12.4 11.5c2.6 0 5 2.6 4.4 5-.5 2-3 1.8-4.4 1.2-1.4.6-4 .8-4.5-1.2-.6-2.4 1.9-5 4.5-5z" />
		</LineIcon>
	);
}

export function MailIcon({ className }: { className?: string }) {
	return (
		<LineIcon className={className}>
			<rect x="3.5" y="5.5" width="17" height="13" rx="2.5" />
			<path d="M4 7.5l8 6 8-6" />
		</LineIcon>
	);
}
