import { joinNames, longWhenLabel, sessionContext } from "@/lib/bookings/booking-copy";
import { formatLondonTime, londonDateOf } from "@/lib/dates/london-time";
import { STUDIO_SIGN_OFF, type EmailContent } from "@/lib/email/message";
import { longDateLabel } from "@/lib/studio/timetable";

export type BookingConfirmationInput = {
	dogNames: readonly string[];
	className: string;
	/** The Doga flag: the owner joins in. */
	ownerAttends: boolean;
	instructorName: string;
	startsAt: Date;
	endsAt: Date;
	/** Absolute URL of My bookings, e.g. "https://nama-stay.kitmakesthings.com/account". */
	accountUrl: string;
};

/** The booking confirmation: its subject and body, as the owner's inbox shows them. Pure: no database. */
export function bookingConfirmationEmail(input: BookingConfirmationInput): EmailContent {
	const { dogNames, className, ownerAttends, instructorName, startsAt, endsAt, accountUrl } = input;
	return {
		subject: `Booking confirmed: ${sessionContext(className, startsAt)}`,
		paragraphs: [
			"Hello,",
			`${joinNames(dogNames)} ${dogNames.length > 1 ? "are" : "is"} booked into ${className} with ${instructorName} on ${longWhenLabel(startsAt, endsAt)}.`,
			ownerAttends
				? "This is a Doga class. You join in. Bring a mat or borrow one of ours."
				: "You can wait beside the mat. No treats during the poses.",
			`You can cancel from My bookings until the session starts: ${accountUrl}`,
			"See you on the mat.",
		],
		signOff: STUDIO_SIGN_OFF,
	};
}

/** The cancellation email: its subject and body. Pure: no database. */
export function bookingCancellationEmail(input: { dogNames: readonly string[]; className: string; startsAt: Date }): EmailContent {
	const { dogNames, className, startsAt } = input;
	return {
		subject: `Booking cancelled: ${sessionContext(className, startsAt)}`,
		paragraphs: [
			"Hello,",
			`Your booking for ${joinNames(dogNames)} in ${className} on ${longDateLabel(londonDateOf(startsAt))} at ${formatLondonTime(startsAt)} has been cancelled.`,
			"The places are available to other owners again.",
			"You are welcome to book another session at any time.",
		],
		signOff: STUDIO_SIGN_OFF,
	};
}

/** The studio cancelled a whole session: one email for all of the owner's dogs that were booked, held or waiting in it. */
export function sessionCancelledEmail(input: {
	bookedDogNames: readonly string[];
	waitlistDogNames: readonly string[];
	className: string;
	startsAt: Date;
}): EmailContent {
	const { bookedDogNames, waitlistDogNames, className, startsAt } = input;
	const cancelled = `The studio has cancelled ${className} on ${longDateLabel(londonDateOf(startsAt))} at ${formatLondonTime(startsAt)}`;
	return {
		subject: `Session cancelled: ${sessionContext(className, startsAt)}`,
		paragraphs: [
			"Hello,",
			bookedDogNames.length > 0 ? `${cancelled}, so your booking for ${joinNames(bookedDogNames)} is cancelled.` : `${cancelled}.`,
			...(waitlistDogNames.length > 0
				? [`${joinNames(waitlistDogNames)} ${waitlistDogNames.length > 1 ? "have" : "has"} been taken off the waitlist.`]
				: []),
			"You are welcome to book another session at any time.",
		],
		signOff: STUDIO_SIGN_OFF,
	};
}
