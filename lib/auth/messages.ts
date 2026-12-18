// The user-facing auth strings, in one place so the pages, actions and the DAL say the same thing.

export const SIGN_IN_FAILED_MESSAGE = "That email and password don't match a demo account. Check them, or create a new demo account.";
export const TOO_MANY_ATTEMPTS_MESSAGE = "Too many attempts, try again in a few minutes.";
export const DEMO_EXPIRED_MESSAGE = "Your demo account has expired. Create a new one.";
export const STUDIO_FULL_MESSAGE = "The studio is fully booked with demo visitors right now. Try again soon.";
export const SERVER_ERROR_MESSAGE = "Something went wrong. Try again.";

export function demoRateLimitMessage(minutes: number): string {
	return `You've created several demo accounts recently. Try again in about ${minutes} ${minutes === 1 ? "minute" : "minutes"}, or sign in with one you already have.`;
}
