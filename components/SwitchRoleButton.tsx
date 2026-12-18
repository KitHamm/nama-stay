"use client";

import { useActionState } from "react";
import { switchDemoRole } from "@/app/actions/auth";
import { Button } from "@/components/ui/Button";
import type { Role } from "@/lib/prisma";
import type { ActionResponse } from "@kithamm/action-response";

type SwitchRoleButtonProps = { currentRole: Role };

/** Switches the signed-in visitor to the other login of their demo session, with no password. */
export function SwitchRoleButton({ currentRole }: SwitchRoleButtonProps) {
	const [state, formAction, pending] = useActionState<ActionResponse | undefined>(switchDemoRole, undefined);
	const label = currentRole === "ADMIN" ? "Switch to dog owner" : "Switch to studio admin";
	return (
		<form action={formAction} className="flex flex-col items-start gap-1">
			<Button type="submit" variant="quiet" size="sm" pending={pending}>
				{pending ? "Switching…" : label}
			</Button>
			{state && !state.ok ? (
				<p role="alert" className="text-sm font-medium text-danger">
					{state.message}
				</p>
			) : null}
		</form>
	);
}
