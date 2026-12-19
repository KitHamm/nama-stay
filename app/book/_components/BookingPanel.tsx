"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import type { BookingFormResponse } from "@/app/actions/bookings";
import { DogCheckbox } from "@/app/book/_components/DogCheckbox";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Button } from "@/components/ui/Button";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { PawIcon } from "@/components/ui/icons";
import { capacityHint, problemCopy } from "@/lib/bookings/booking-copy";
import type { BookingStatus } from "@/lib/bookings/booking-rules";
import { bookSessionPath } from "@/lib/bookings/links";
import type { BookingDogOption } from "@/lib/dal/bookings";
import { timetableHref } from "@/lib/studio/timetable";

type BookingPanelProps = {
	status: BookingStatus;
	classSlug: string;
	className: string;
	ownerAttends: boolean;
	spotsLeft: number;
	dogs: BookingDogOption[];
	/** Only for the full state: other sessions of this class with spots. */
	alternatives: { id: string; label: string; context: string }[];
	bookAction: (previous: BookingFormResponse | undefined, formData: FormData) => Promise<BookingFormResponse>;
};

/**
 * The dog checklist and Confirm booking. The form posts to the server action with or without JavaScript; this component
 * adds the live hint and keeps the selection across a refusal.
 */
export function BookingPanel({ status, classSlug, className, ownerAttends, spotsLeft, dogs, alternatives, bookAction }: BookingPanelProps) {
	const [state, formAction, pending] = useActionState(bookAction, undefined);
	const problem = state && !state.ok && "payload" in state ? state.payload.problem : null;
	// The action's answer wins when the re-render hasn't caught up with the page's state.
	const view: BookingStatus = problem?.kind === "started" ? "started" : problem?.kind === "full" && status === "open" ? "full" : status;
	// The selection survives a refusal. With JavaScript it is this state, and each box's defaultChecked follows it so the
	// form reset after the action restores the ticks; without JavaScript the action's response carries it back and the
	// server render ticks the boxes.
	const [selected, setSelected] = useState<string[]>(() => (state && !state.ok && "payload" in state ? state.payload.selected : []));
	// Derived, not stored: a dog booked or removed in another tab drops out of the selection.
	const bookableIds = new Set(dogs.filter((dog) => !dog.alreadyBooked).map((dog) => dog.id));
	const chosen = selected.filter((id) => bookableIds.has(id));
	const hint = capacityHint(spotsLeft, chosen.length);
	const alertRef = useRef<HTMLDivElement>(null);
	// Every failure moves focus to its alert, so keyboard and screen reader users land on what went wrong.
	useEffect(() => {
		if (state && !state.ok) alertRef.current?.focus();
	}, [state]);

	function toggle(id: string, checked: boolean) {
		setSelected((current) => {
			if (!checked) return current.filter((existing) => existing !== id);
			return current.includes(id) ? current : [...current, id];
		});
	}

	if (view === "started") {
		return (
			<AlertBanner ref={alertRef} focusable tone="info" title="This session has already started." live={false}>
				<p>Choose a later session from the timetable.</p>
				<ButtonLink href="/timetable" variant="secondary" size="sm">
					View timetable
				</ButtonLink>
			</AlertBanner>
		);
	}

	if (view === "no-dogs") {
		return (
			<EmptyState
				icon={<PawIcon className="size-14 text-brand" />}
				title="Add a dog first"
				action={<ButtonLink href="/dogs/new">Add a dog</ButtonLink>}
			>
				You need at least one dog on your account to make a booking.
			</EmptyState>
		);
	}

	if (view === "full") {
		return (
			<>
				<AlertBanner ref={alertRef} focusable tone="error" title="This session is full." live={false}>
					<p>There are no spots left. Another time may suit you.</p>
				</AlertBanner>
				{alternatives.length > 0 ? (
					<Card as="div" flat className="mt-5">
						<h3 className="text-lg">Other {className} sessions</h3>
						<ul className="mt-3 grid gap-2">
							{alternatives.map((alternative) => (
								<li key={alternative.id} className="flex flex-wrap items-center justify-between gap-3">
									<span>{alternative.label}</span>
									<ButtonLink href={bookSessionPath(alternative.id)} variant="secondary" size="sm">
										Book
										<span className="sr-only"> {alternative.context}</span>
									</ButtonLink>
								</li>
							))}
						</ul>
					</Card>
				) : null}
			</>
		);
	}

	// The failure alert for a refusal that keeps the form open (too many dogs, no dogs chosen, a dog unbookable), or for
	// a problem the server returned without one (expired, server error, not found).
	const copy = problem ? problemCopy(problem) : null;
	const failureAlert =
		state && !state.ok ? (
			copy ? (
				<AlertBanner ref={alertRef} focusable live={false} id="booking-error" tone={copy.tone} title={copy.title}>
					{copy.body ? <p>{copy.body}</p> : null}
				</AlertBanner>
			) : (
				<AlertBanner ref={alertRef} focusable live={false} id="booking-error" tone="error" title={state.message}>
					{state.code === "EXPIRED" ? (
						<p>
							<Link href="/sign-in">Create a new demo account</Link>
						</p>
					) : null}
				</AlertBanner>
			)
		) : null;

	return (
		<form action={formAction} noValidate className="grid gap-5">
			{ownerAttends ? (
				<AlertBanner tone="info" title="You join in." live={false}>
					<p>{`${className} is for dog and owner together. Bring a mat or borrow one of ours.`}</p>
				</AlertBanner>
			) : null}
			<fieldset aria-describedby={failureAlert ? "booking-hint booking-error" : "booking-hint"}>
				<legend className="mb-3 text-sm font-semibold text-ink">Which dogs are coming?</legend>
				<div className="grid gap-3 sm:grid-cols-2">
					{dogs.map((dog) => (
						<DogCheckbox
							key={dog.id}
							dog={dog}
							defaultChecked={chosen.includes(dog.id)}
							onChange={(checked) => toggle(dog.id, checked)}
						/>
					))}
				</div>
			</fieldset>
			<div id="booking-hint" aria-live="polite">
				{hint.kind === "hint" ? (
					<p className="text-sm text-ink-muted">{hint.text}</p>
				) : (
					<AlertBanner tone="warning" title={hint.title} live={false}>
						<p>{hint.body}</p>
						<ButtonLink href={timetableHref(classSlug)} variant="secondary" size="sm">
							See other sessions
						</ButtonLink>
					</AlertBanner>
				)}
			</div>
			{failureAlert}
			<div className="flex flex-wrap items-center gap-3">
				<Button type="submit" size="lg" pending={pending}>
					{pending ? "Booking…" : "Confirm booking"}
				</Button>
				<ButtonLink href="/timetable" variant="quiet" size="lg">
					Cancel
				</ButtonLink>
			</div>
		</form>
	);
}
