"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { PlusIcon } from "@/components/ui/icons";
import { ClassTypeForm } from "@/app/admin/classes/_components/ClassTypeForm";
import type { AdminClassType } from "@/lib/dal/admin";

/** The Edit button for a row, or the Add class type button when there is no class type. Both open the form in a dialog. */
export function ClassTypeEditor({ classType }: { classType?: AdminClassType }) {
	const [open, setOpen] = useState(false);
	// A new key per opening, so the form starts from the saved values every time.
	const [opening, setOpening] = useState(0);
	function openDialog() {
		setOpening((count) => count + 1);
		setOpen(true);
	}
	const trigger = classType ? (
		<Button variant="secondary" size="sm" aria-haspopup="dialog" onClick={openDialog}>
			Edit
			<span className="sr-only"> {classType.name}</span>
		</Button>
	) : (
		<Button size="sm" aria-haspopup="dialog" onClick={openDialog}>
			Add class type
			<PlusIcon className="size-4" />
		</Button>
	);
	return (
		<>
			{trigger}
			<Dialog open={open} onClose={() => setOpen(false)} title={classType ? "Edit class type" : "New class type"}>
				{open ? <ClassTypeForm key={opening} classType={classType} onDone={() => setOpen(false)} /> : null}
			</Dialog>
		</>
	);
}
