"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

type SetStatus = (text: string) => void;

const StatusSetterContext = createContext<SetStatus | null>(null);

/**
 * A shared polite announcement region. It sits in a layout, above the page's loading boundary, so the live region is
 * always mounted and the text changes inside it. Screen readers announce a change to a region that already exists,
 * not a region inserted with its text.
 */
export function LiveStatusRegion({ children }: { children: ReactNode }) {
	const [text, setText] = useState("");
	return (
		<StatusSetterContext.Provider value={setText}>
			{children}
			<p aria-live="polite" className="sr-only">
				{text}
			</p>
		</StatusSetterContext.Provider>
	);
}

/**
 * Renders nothing; passes the text up to the layout's live region whenever it changes. When it unmounts (the page
 * changes), the region is cleared, so the same text shown again later is a real change and is announced again.
 */
export function LiveStatus({ text }: { text: string }) {
	const setStatus = useContext(StatusSetterContext);
	useEffect(() => {
		setStatus?.(text);
	}, [setStatus, text]);
	// Clears only on unmount: clearing on every text change would batch with the new text and leave it unchanged.
	useEffect(() => () => setStatus?.(""), [setStatus]);
	return null;
}
