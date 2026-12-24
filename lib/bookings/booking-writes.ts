import "server-only";
import type { prisma } from "@/lib/prisma";
import { bookingConfirmationEmail } from "@/lib/email/booking-emails";
import { sendOwnerEmail } from "@/lib/email/send-owner-email";
import { ACCOUNT_PATH } from "@/lib/bookings/flash";
import { siteUrl } from "@/lib/site/site-url";

/** A booking just written: what its confirmation and flash say. */
export type BookedSession = {
	dogNames: string[];
	className: string;
	ownerAttends: boolean;
	instructorName: string;
	startsAt: Date;
	endsAt: Date;
};

/**
 * Writes one booking of these dogs into the session, as one booking. The caller holds the session and dog locks and has
 * already counted the spots.
 */
export async function createBooking(
	db: Pick<typeof prisma, "booking">,
	scope: { demoSessionId: string; classSessionId: string; ownerUserId: string },
	dogIds: readonly string[],
): Promise<void> {
	await db.booking.create({
		data: {
			demoSessionId: scope.demoSessionId,
			classSessionId: scope.classSessionId,
			ownerUserId: scope.ownerUserId,
			dogs: { create: dogIds.map((dogId) => ({ dogId, demoSessionId: scope.demoSessionId, classSessionId: scope.classSessionId })) },
		},
		select: { id: true },
	});
}

/**
 * The booking confirmation. Call after the commit, best effort: a failed send is logged inside and the booking stands.
 */
export async function sendBookingConfirmation(
	scope: { demoSessionId: string; ownerUserId: string; sessionId: string },
	booked: BookedSession,
): Promise<void> {
	await sendOwnerEmail(
		{ demoSessionId: scope.demoSessionId, ownerUserId: scope.ownerUserId },
		bookingConfirmationEmail({
			dogNames: booked.dogNames,
			className: booked.className,
			ownerAttends: booked.ownerAttends,
			instructorName: booked.instructorName,
			startsAt: booked.startsAt,
			endsAt: booked.endsAt,
			accountUrl: new URL(ACCOUNT_PATH, siteUrl()).href,
		}),
		{ sessionId: scope.sessionId },
	);
}
