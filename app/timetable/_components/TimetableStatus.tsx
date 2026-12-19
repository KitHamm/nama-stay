"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

type SetStatus = (text: string) => void;

const StatusSetterContext = createContext<SetStatus | null>(null);

/**
 * The timetable's results announcement. It sits in the layout, above the page's loading boundary, so the live region is
 * always mounted and the summary changes inside it. Screen readers announce a change to a region that already exists,
 * not a region inserted with its text.
 */
export function TimetableStatusRegion({ children }: { children: ReactNode }) {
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

/** Renders nothing; passes the summary up to the layout's live region whenever it changes. */
export function TimetableSummary({ text }: { text: string }) {
	const setStatus = useContext(StatusSetterContext);
	useEffect(() => {
		setStatus?.(text);
	}, [setStatus, text]);
	return null;
}
