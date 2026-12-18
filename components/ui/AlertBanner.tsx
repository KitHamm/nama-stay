import type { ReactNode, Ref } from "react";
import { ErrorIcon, InfoIcon, SuccessIcon, WarningIcon } from "@/components/ui/icons";

type AlertTone = "info" | "success" | "warning" | "error";

type AlertBannerProps = {
	tone: AlertTone;
	title: string;
	children?: ReactNode;
	id?: string;
	ref?: Ref<HTMLDivElement>;
	/** Adds tabIndex -1 so a form can move focus to it. */
	focusable?: boolean;
	/** false: no live role (for notices present on page load). */
	live?: boolean;
	className?: string;
};

// Static class strings, so Tailwind sees every class.
const TONES: Record<AlertTone, { box: string; icon: string; Icon: typeof InfoIcon }> = {
	info: { box: "border-info bg-info-soft", icon: "text-info", Icon: InfoIcon },
	success: { box: "border-success bg-success-soft", icon: "text-success", Icon: SuccessIcon },
	warning: { box: "border-warning bg-warning-soft", icon: "text-warning", Icon: WarningIcon },
	error: { box: "border-danger bg-danger-soft", icon: "text-danger", Icon: ErrorIcon },
};

/** A notice. Errors and warnings are announced at once (role alert); the others politely (role status). */
export function AlertBanner({ tone, title, children, id, ref, focusable, live, className }: AlertBannerProps) {
	const { box, icon, Icon } = TONES[tone];
	const role = live === false ? undefined : tone === "error" || tone === "warning" ? "alert" : "status";
	return (
		<div
			ref={ref}
			id={id}
			tabIndex={focusable ? -1 : undefined}
			role={role}
			className={`flex items-start gap-3 rounded-md border-2 px-4.5 py-4 text-base text-ink ${box} ${className ?? ""}`}
		>
			<Icon className={`mt-0.5 size-5.5 shrink-0 ${icon}`} />
			<div className="min-w-0 flex-1 space-y-1.5">
				<p className="font-semibold">{title}</p>
				{children}
			</div>
		</div>
	);
}
