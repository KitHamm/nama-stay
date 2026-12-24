import { deadlineLabel, heldForLabel, joinNames, longWhenLabel, sessionContext } from "@/lib/bookings/booking-copy";
import { formatLondonTime, londonDateOf } from "@/lib/dates/london-time";
import { STUDIO_SIGN_OFF, type EmailContent } from "@/lib/email/message";
import { longDateLabel } from "@/lib/studio/timetable";

// The waitlist's emails, as booking-emails.ts writes the booking ones: pure, no database.

/** The word for one dog's spot or several dogs' spots, as the email's sentences need it. */
function plainOrPlural(count: number, one: string, many: string): string {
	return count > 1 ? many : one;
}

/** A spot was held for the owner's dogs: the offer, with the deadline and the link to the booking page. */
export function spotHeldEmail(input: {
	dogNames: readonly string[];
	className: string;
	instructorName: string;
	startsAt: Date;
	endsAt: Date;
	deadline: Date;
	bookUrl: string;
	now: Date;
}): EmailContent {
	const { dogNames, className, instructorName, startsAt, endsAt, deadline, bookUrl, now } = input;
	const many = dogNames.length > 1;
	const names = joinNames(dogNames);
	return {
		subject: `${heldForLabel(dogNames)}: ${sessionContext(className, startsAt)}`,
		paragraphs: [
			"Hello,",
			`${many ? "Spots have opened" : "A spot has opened"} in ${className} with ${instructorName} on ${longWhenLabel(startsAt, endsAt)}. ${many ? "They are held" : "It is held"} for ${names} until ${deadlineLabel(deadline, now)}.`,
			`Book or decline ${plainOrPlural(dogNames.length, "it", "them")} here: ${bookUrl}`,
			`If you do nothing, ${plainOrPlural(dogNames.length, "it passes", "they pass")} to the next dog in line.`,
		],
		signOff: STUDIO_SIGN_OFF,
	};
}

/** A held spot was not claimed in time, so it has been released. */
export function holdLapsedEmail(input: {
	dogNames: readonly string[];
	className: string;
	startsAt: Date;
	deadline: Date;
	now: Date;
}): EmailContent {
	const { dogNames, className, startsAt, deadline, now } = input;
	const many = dogNames.length > 1;
	return {
		subject: `Hold ended: ${sessionContext(className, startsAt)}`,
		paragraphs: [
			"Hello,",
			many
				? `The spots held for ${joinNames(dogNames)} were not claimed by ${deadlineLabel(deadline, now)}, so they have been released.`
				: `The spot held for ${joinNames(dogNames)} was not claimed by ${deadlineLabel(deadline, now)}, so it has been released.`,
			"You can join the waitlist again if the session is still full.",
		],
		signOff: STUDIO_SIGN_OFF,
	};
}

/** The studio cancelled a booking for the owner. Regulars have no login, so only the visitor's bookings get this. */
export function studioCancellationEmail(input: { dogNames: readonly string[]; className: string; startsAt: Date }): EmailContent {
	const { dogNames, className, startsAt } = input;
	return {
		subject: `Booking cancelled: ${sessionContext(className, startsAt)}`,
		paragraphs: [
			"Hello,",
			`The studio has cancelled your booking for ${joinNames(dogNames)} in ${className} on ${longDateLabel(londonDateOf(startsAt))} at ${formatLondonTime(startsAt)}.`,
			"You are welcome to book another session at any time.",
		],
		signOff: STUDIO_SIGN_OFF,
	};
}
