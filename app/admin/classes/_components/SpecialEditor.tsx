"use client";

import { useState } from "react";
import { flushSync } from "react-dom";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { PlusIcon } from "@/components/ui/icons";
import { SpecialForm } from "@/app/admin/classes/_components/SpecialForm";
import type { AdminSpecial } from "@/lib/dal/admin";

type SpecialEditorProps = {
	special?: AdminSpecial;
	classTypes: { id: string; name: string; durationMinutes: number; capacity: number }[];
	instructors: { id: string; name: string }[];
	dateRange: { min: string; max: string };
};

/** The Add special session button, or the Edit button for a row. Both open the special session form in a dialog. */
export function SpecialEditor({ special, classTypes, instructors, dateRange }: SpecialEditorProps) {
	const [open, setOpen] = useState(false);
	// A new key per opening, so the form starts from the saved values every time.
	const [opening, setOpening] = useState(0);
	function openDialog() {
		setOpening((count) => count + 1);
		setOpen(true);
	}
	// Closed at once, not batched with the notice that follows: the page behind an open modal is inert, so the notice couldn't
	// take focus. Does nothing when the row, and this editor with it, has already gone.
	function closeDialog() {
		flushSync(() => setOpen(false));
	}
	const trigger = special ? (
		<Button variant="secondary" size="sm" aria-haspopup="dialog" onClick={openDialog}>
			Edit
			<span className="sr-only">{` ${special.title}`}</span>
		</Button>
	) : (
		<Button size="sm" aria-haspopup="dialog" onClick={openDialog}>
			Add special session
			<PlusIcon className="size-4" />
		</Button>
	);
	return (
		<>
			{trigger}
			<Dialog open={open} onClose={() => setOpen(false)} title={special ? "Edit special session" : "Add special session"}>
				{open ? (
					<SpecialForm
						key={opening}
						special={special}
						classTypes={classTypes}
						instructors={instructors}
						dateRange={dateRange}
						onDone={closeDialog}
					/>
				) : null}
			</Dialog>
		</>
	);
}
