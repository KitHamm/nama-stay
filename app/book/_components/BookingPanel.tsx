"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import type { BookingFormResponse } from "@/app/actions/bookings";
import { AlternativeSessions, type AlternativeSession } from "@/app/book/_components/AlternativeSessions";
import { CancelledAlert } from "@/app/book/_components/CancelledAlert";
import { DogCheckbox } from "@/app/book/_components/DogCheckbox";
import { ResponseAlert } from "@/app/book/_components/ResponseAlert";
import { StartedAlert } from "@/app/book/_components/StartedAlert";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Button } from "@/components/ui/Button";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { EmptyState } from "@/components/ui/EmptyState";
import { PawIcon } from "@/components/ui/icons";
import { capacityHint, dogUnavailableReason } from "@/lib/bookings/booking-copy";
import { problemOf, SHOWN_DETAILS_FIELD, type BookingStatus } from "@/lib/bookings/booking-rules";
import { ACCOUNT_PATH } from "@/lib/bookings/flash";
import type { BookingDogOption } from "@/lib/dal/bookings";
import { timetableHref } from "@/lib/studio/timetable";

type BookingPanelProps = {
	status: BookingStatus;
	classSlug: string;
	className: string;
	ownerAttends: boolean;
	spotsLeft: number;
	dogs: BookingDogOption[];
	/** For the full and cancelled states: other sessions of this class with spots. */
	alternatives: AlternativeSession[];
	bookAction: (previous: BookingFormResponse | undefined, formData: FormData) => Promise<BookingFormResponse>;
	/** Joins the waitlist. Without it the full state offers no waitlist form. */
	joinAction?: (previous: BookingFormResponse | undefined, formData: FormData) => Promise<BookingFormResponse>;
	/** The owner has a spot held on this session. The full banner then says the spots left are not free for them. */
	hasHold?: boolean;
	/** A special's details as the page showed them, sent back with the booking so a moved special refuses it. */
	shownDetails?: string;
};

/** The dog ids a refused response echoes back, so a re-render keeps the ticks. */
function echoedSelection(response: BookingFormResponse | undefined): string[] | undefined {
	return response && !response.ok && "payload" in response ? response.payload.selected : undefined;
}

/**
 * The dog checklist for booking and, when the session is full, for joining the waitlist. The forms post to the server
 * actions with or without JavaScript; this component adds the live hint and keeps the selection across a refusal. One
 * component holds both forms on purpose: when a spot opens or the session fills between loading and pressing, the page
 * swaps forms and the message, the focus and the ticked dogs carry over.
 */
export function BookingPanel({
	status,
	classSlug,
	className,
	ownerAttends,
	spotsLeft,
	dogs,
	alternatives,
	bookAction,
	joinAction,
	hasHold = false,
	shownDetails,
}: BookingPanelProps) {
	const [state, formAction, pending] = useActionState(bookAction, undefined);
	const [joinState, joinFormAction, joining] = useActionState(joinAction ?? bookAction, undefined);
	const bookProblem = problemOf(state);
	const joinProblem = problemOf(joinState);
	// The action's answer wins when the re-render hasn't caught up with the page's state.
	const view: BookingStatus =
		status === "cancelled" || bookProblem?.kind === "cancelled" || joinProblem?.kind === "cancelled"
			? "cancelled"
			: bookProblem?.kind === "started" || joinProblem?.kind === "started"
				? "started"
				: bookProblem?.kind === "full" && status === "open" && joinProblem?.kind !== "spots-open"
					? "full"
					: status;
	// The selection survives a refusal. With JavaScript it is this state, and each box's defaultChecked follows it so the
	// form reset after the action restores the ticks; without JavaScript the action's response carries it back and the
	// server render ticks the boxes.
	const [selected, setSelected] = useState<string[]>(() => echoedSelection(state) ?? echoedSelection(joinState) ?? []);
	// Derived, not stored: a dog booked, removed or placed on the waitlist in another tab drops out of the selection.
	const bookableIds = new Set(dogs.filter((dog) => dogUnavailableReason(dog) === undefined).map((dog) => dog.id));
	const chosen = selected.filter((id) => bookableIds.has(id));
	const hint = capacityHint(spotsLeft, chosen.length);
	const alertRef = useRef<HTMLDivElement>(null);
	// Every failure moves focus to its alert, so keyboard and screen reader users land on what went wrong.
	useEffect(() => {
		if (state && !state.ok) alertRef.current?.focus();
	}, [state]);
	useEffect(() => {
		if (joinState && !joinState.ok) alertRef.current?.focus();
	}, [joinState]);

	function toggle(id: string, checked: boolean) {
		setSelected((current) => {
			if (!checked) return current.filter((existing) => existing !== id);
			return current.includes(id) ? current : [...current, id];
		});
	}

	if (view === "cancelled") return <CancelledAlert ref={alertRef} className={className} alternatives={alternatives} />;
	if (view === "started") return <StartedAlert ref={alertRef} />;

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
		// A join's own failure takes the focus when it shows; the full alert keeps it otherwise. A spot-open answer isn't a failure
		// here: the page catches up with it on the revalidation.
		const joinFailure = joinState && !joinState.ok && joinProblem?.kind !== "spots-open" ? joinState : undefined;
		const joinable = dogs.filter((dog) => dogUnavailableReason(dog) === undefined);
		return (
			<>
				<AlertBanner
					ref={joinFailure ? undefined : alertRef}
					focusable
					live={false}
					tone={hasHold ? "info" : "error"}
					title={hasHold ? "No other spots are free." : "This session is full."}
				>
					{hasHold ? null : <p>There are no spots left. Another time may suit you.</p>}
				</AlertBanner>
				{joinAction ? (
					<form action={joinFormAction} noValidate className="grid gap-5">
						<fieldset aria-describedby={joinFailure ? "waitlist-hint waitlist-error" : "waitlist-hint"}>
							<legend className="mb-3 text-sm font-semibold text-ink">Which dogs should wait?</legend>
							<div className="grid gap-3 sm:grid-cols-2">
								{dogs.map((dog) => (
									<DogCheckbox
										key={dog.id}
										dog={dog}
										unavailable={dogUnavailableReason(dog)}
										defaultChecked={chosen.includes(dog.id)}
										onChange={(checked) => toggle(dog.id, checked)}
									/>
								))}
							</div>
						</fieldset>
						<p id="waitlist-hint" className="text-sm text-ink-muted">
							{joinable.length === 0
								? "Your dogs are already booked or waiting."
								: "If a spot opens we hold it for two hours and write to you in the demo inbox."}
						</p>
						{joinFailure ? <ResponseAlert response={joinFailure} id="waitlist-error" ref={alertRef} /> : null}
						{joinable.length === 0 ? (
							<div>
								<ButtonLink href={ACCOUNT_PATH} variant="secondary" size="lg">
									View my bookings
								</ButtonLink>
							</div>
						) : (
							<div className="flex flex-wrap items-center gap-3">
								<Button type="submit" size="lg" pending={joining}>
									{joining ? "Joining…" : "Join waitlist"}
								</Button>
								<ButtonLink href="/timetable" variant="quiet" size="lg">
									Cancel
								</ButtonLink>
							</div>
						)}
					</form>
				) : null}
				<AlternativeSessions className={className} alternatives={alternatives} />
			</>
		);
	}

	// The open view's alert: the booking's failure when it isn't "full", else the join's answer when a spot has opened.
	const failure = state && !state.ok && bookProblem?.kind !== "full" ? state : joinProblem?.kind === "spots-open" ? joinState : undefined;
	const failureAlert = failure ? <ResponseAlert response={failure} id="booking-error" ref={alertRef} /> : null;

	return (
		<form action={formAction} noValidate className="grid gap-5">
			{shownDetails ? <input type="hidden" name={SHOWN_DETAILS_FIELD} value={shownDetails} /> : null}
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
							unavailable={dogUnavailableReason(dog)}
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
