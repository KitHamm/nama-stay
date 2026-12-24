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
const CurrentNoticeContext = createContext<Notice | null>(null);

/** The notice's banner, where the page puts it. Renders nothing when there is no notice. */
export function AdminNoticeArea() {
	const notice = useContext(CurrentNoticeContext);
	const bannerRef = useRef<HTMLDivElement>(null);
	// After a removal the button that had focus is gone, so focus moves to the notice. DOM only, no state.
	useEffect(() => {
		if (notice?.focus) bannerRef.current?.focus();
	}, [notice]);
	if (!notice) return null;
	return (
		<div className="mb-6">
			<AlertBanner key={notice.id} ref={bannerRef} focusable tone={notice.tone} title={notice.message} live={false} />
			<LiveStatus text={notice.message} />
		</div>
	);
}

/**
 * Holds the notice for its children. Without `placed` the banner sits above them. The page puts AdminNoticeArea where the
 * notice belongs, because a button outside that area shows one.
 */
export function AdminNoticeProvider({ children, placed = false }: { children: ReactNode; placed?: boolean }) {
	const [notice, setNotice] = useState<Notice | null>(null);
	const show = useCallback<ShowNotice>((tone, message, options) => {
		setNotice((current) => ({ id: (current?.id ?? 0) + 1, tone, message, focus: options?.focus ?? false }));
	}, []);
	return (
		<NoticeContext value={show}>
			<CurrentNoticeContext value={notice}>
				{placed ? null : <AdminNoticeArea />}
				{children}
			</CurrentNoticeContext>
		</NoticeContext>
	);
}

export function useAdminNotice(): ShowNotice {
	return useContext(NoticeContext);
}

/** The notice showing now, for content that depends on it. Null when there is none. */
export function useCurrentAdminNotice(): Notice | null {
	return useContext(CurrentNoticeContext);
}
