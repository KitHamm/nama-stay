"use client";

import { startTransition, useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import type { ActionResponse } from "@kithamm/action-response";
import type { BookingFormResponse } from "@/app/actions/bookings";
import type { AlternativeSession } from "@/app/book/_components/AlternativeSessions";
import { CancelledAlert } from "@/app/book/_components/CancelledAlert";
import { DogCheckbox } from "@/app/book/_components/DogCheckbox";
import { ResponseAlert } from "@/app/book/_components/ResponseAlert";
import { StartedAlert } from "@/app/book/_components/StartedAlert";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { declineDialogBody, heldForLabel } from "@/lib/bookings/booking-copy";
import { problemOf } from "@/lib/bookings/booking-rules";
import type { OwnerDog } from "@/lib/dal/dogs";

export type HeldSpot = { dog: OwnerDog; /** ISO time the hold ends. */ until: string; untilLabel: string };

type HeldSpotPanelProps = {
	holds: HeldSpot[];
	/** sessionContext of the session, for the button and dialog screen-reader text. */
	context: string;
	claimAction: (previous: BookingFormResponse | undefined, formData: FormData) => Promise<BookingFormResponse>;
	declineAction: (dogIds: string[]) => Promise<ActionResponse>;
	/** The usual booking panel, shown below the hold. */
	children: ReactNode;
	/** For the cancelled state, when a claim finds the session cancelled. */
	className?: string;
	/** For the cancelled state, when a claim finds the session cancelled. */
	alternatives?: AlternativeSession[];
};

/**
 * The spots held for the owner's dogs: the dogs ticked, Claim spot and Decline. It is always rendered, even with no holds, so its
 * message survives when the hold it was about has gone.
 */
export function HeldSpotPanel({
	holds,
	context,
	claimAction,
	declineAction,
	children,
	className = "",
	alternatives = [],
}: HeldSpotPanelProps) {
	const [claimState, claimFormAction, claiming] = useActionState(claimAction, undefined);
	const [declineState, declineDispatch, declining] = useActionState<ActionResponse | undefined, string[]>(
		async (_previous, dogIds) => declineAction(dogIds),
		undefined,
	);
	// The boxes the owner unticked. A refused claim's selection sets it on a server render; a spot offered later starts ticked.
	const [unticked, setUnticked] = useState<string[]>(() =>
		claimState && !claimState.ok && "payload" in claimState
			? holds.filter((hold) => !claimState.payload.selected.includes(hold.dog.id)).map((hold) => hold.dog.id)
			: [],
	);
	// Set by the handlers, not an effect, so the last action is known the moment it is pressed. Claim is the default, so a
	// claim without JavaScript still shows its failure.
	const [lastAction, setLastAction] = useState<"claim" | "decline">("claim");
	const alertRef = useRef<HTMLDivElement>(null);
	// Every failure moves focus to its alert, so keyboard and screen reader users land on what went wrong.
	useEffect(() => {
		if (claimState && !claimState.ok) alertRef.current?.focus();
	}, [claimState]);
	useEffect(() => {
		if (declineState && !declineState.ok) alertRef.current?.focus();
	}, [declineState]);

	// A claim that finds the session cancelled or started has nothing else to offer: that notice is the whole answer.
	// Both leave out children on purpose (the cancelled one too), or the notice would show twice.
	if (problemOf(claimState)?.kind === "cancelled") {
		return <CancelledAlert ref={alertRef} className={className} alternatives={alternatives} />;
	}
	if (problemOf(claimState)?.kind === "started") return <StartedAlert ref={alertRef} />;

	// Show the failure of whichever action answered last, so a failed decline is not hidden by an older claim error.
	const lastResponse = lastAction === "decline" ? declineState : claimState;
	const failure = lastResponse && !lastResponse.ok ? lastResponse : undefined;

	function toggle(id: string, checked: boolean) {
		setUnticked((current) => {
			if (checked) return current.filter((existing) => existing !== id);
			return current.includes(id) ? current : [...current, id];
		});
	}

	if (holds.length === 0) {
		return (
			<>
				{failure ? <ResponseAlert response={failure} id="hold-error" ref={alertRef} /> : null}
				{children}
			</>
		);
	}

	const names = holds.map((hold) => hold.dog.name);
	const many = holds.length > 1;
	return (
		<>
			<Card as="section" emphasis aria-labelledby="held-heading">
				<h2 id="held-heading" className="text-2xl">
					{heldForLabel(names)}
				</h2>
				<form action={claimFormAction} onSubmit={() => setLastAction("claim")} noValidate className="mt-5 grid gap-5">
					<fieldset aria-describedby={failure ? "held-note hold-error" : "held-note"}>
						<legend className="mb-3 text-sm font-semibold text-ink">Which dogs are taking their spot?</legend>
						<div className="grid gap-3 sm:grid-cols-2">
							{holds.map((hold) => (
								<DogCheckbox
									key={hold.dog.id}
									dog={hold.dog}
									note={`Held until ${hold.untilLabel}`}
									defaultChecked={!unticked.includes(hold.dog.id)}
									onChange={(checked) => toggle(hold.dog.id, checked)}
								/>
							))}
						</div>
					</fieldset>
					{holds.map((hold) => (
						<input key={hold.dog.id} type="hidden" name={`until:${hold.dog.id}`} value={hold.until} />
					))}
					<p id="held-note" className="text-sm text-ink-muted">
						{`If you do nothing, ${many ? "the spots pass" : "the spot passes"} to the next dog in line.`}
					</p>
					{failure ? <ResponseAlert response={failure} id="hold-error" ref={alertRef} /> : null}
					<div className="flex flex-wrap items-center gap-3">
						<Button type="submit" size="lg" pending={claiming}>
							{claiming ? "Claiming…" : "Claim spot"}
							{claiming ? null : <span className="sr-only"> {context}</span>}
						</Button>
						<ConfirmDialog
							triggerLabel={declining ? "Declining…" : "Decline"}
							triggerVariant="danger-quiet"
							triggerSize="lg"
							triggerContext={context}
							triggerPending={declining}
							title={many ? "Give up these spots?" : "Give up this spot?"}
							confirmLabel={many ? "Give up spots" : "Give up spot"}
							cancelLabel={many ? "Keep spots" : "Keep spot"}
							onConfirm={() => {
								setLastAction("decline");
								startTransition(() => declineDispatch(holds.map((hold) => hold.dog.id)));
							}}
						>
							{declineDialogBody(context, names)}
						</ConfirmDialog>
					</div>
				</form>
			</Card>
			{children}
		</>
	);
}
