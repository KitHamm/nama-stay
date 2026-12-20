"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { PlusIcon } from "@/components/ui/icons";
import { SlotForm } from "@/app/admin/classes/_components/SlotForm";
import type { AdminSlot } from "@/lib/dal/admin";
import { WEEKDAY_LABELS } from "@/lib/studio/weekdays";

type SlotEditorProps = {
	slot?: AdminSlot;
	classTypes: { id: string; name: string }[];
	instructors: { id: string; name: string }[];
};

/** The Add session button, or the Edit button for a row. Both open the schedule form in a dialog. */
export function SlotEditor({ slot, classTypes, instructors }: SlotEditorProps) {
	const [open, setOpen] = useState(false);
	// A new key per opening, so the form starts from the saved values every time.
	const [opening, setOpening] = useState(0);
	function openDialog() {
		setOpening((count) => count + 1);
		setOpen(true);
	}
	const trigger = slot ? (
		<Button variant="secondary" size="sm" aria-haspopup="dialog" onClick={openDialog}>
			Edit
			<span className="sr-only">{` ${WEEKDAY_LABELS[slot.weekday]} ${slot.startTime}`}</span>
		</Button>
	) : (
		<Button size="sm" aria-haspopup="dialog" onClick={openDialog}>
			Add session
			<PlusIcon className="size-4" />
		</Button>
	);
	return (
		<>
			{trigger}
			<Dialog open={open} onClose={() => setOpen(false)} title={slot ? "Edit session" : "Add to weekly schedule"}>
				{open ? (
					<SlotForm key={opening} slot={slot} classTypes={classTypes} instructors={instructors} onDone={() => setOpen(false)} />
				) : null}
			</Dialog>
		</>
	);
}
