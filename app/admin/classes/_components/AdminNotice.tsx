"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { LiveStatus } from "@/components/LiveStatus";
import { AlertBanner } from "@/components/ui/AlertBanner";

// The flash for dialog forms and removals. They return ok(message) rather than redirecting, because a redirect to the
// same page would leave an open dialog open.

type NoticeTone = "success" | "error";
type Notice = { id: number; tone: NoticeTone; message: string; focus: boolean };
type ShowNotice = (tone: NoticeTone, message: string, options?: { focus?: boolean }) => void;

const NoticeContext = createContext<ShowNotice>(() => undefined);

export function AdminNoticeProvider({ children }: { children: ReactNode }) {
	const [notice, setNotice] = useState<Notice | null>(null);
	const bannerRef = useRef<HTMLDivElement>(null);
	const show = useCallback<ShowNotice>((tone, message, options) => {
		setNotice((current) => ({ id: (current?.id ?? 0) + 1, tone, message, focus: options?.focus ?? false }));
	}, []);
	// After a removal the button that had focus is gone, so focus moves to the notice. DOM only, no state.
	useEffect(() => {
		if (notice?.focus) bannerRef.current?.focus();
	}, [notice]);
	return (
		<NoticeContext value={show}>
			{notice ? (
				<div className="mb-6">
					<AlertBanner key={notice.id} ref={bannerRef} focusable tone={notice.tone} title={notice.message} live={false} />
					<LiveStatus text={notice.message} />
				</div>
			) : null}
			{children}
		</NoticeContext>
	);
}

export function useAdminNotice(): ShowNotice {
	return useContext(NoticeContext);
}
